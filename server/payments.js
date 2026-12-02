import { randomUUID } from 'node:crypto';
import { boosters, frames, packs, termsVersion } from '../src/catalog.js';
import { extendBoost, revokeBoost } from './boosts.js';
import { check, quantityOf } from './game.js';

const invoiceDuration = 30 * 60 * 1000;
const checkoutHold = 10 * 60 * 1000;

function purchase(key, quantity) {
  const pack = packs.find(item => item.key === key);
  const boost = boosters.find(item => item.key === key);
  const frame = frames.find(item => item.key === key && item.stars);
  if (pack) return { title: pack.title, stars: pack.stars, grant: { kind: 'credits', amount: pack.amount } };
  if (boost) return { title: boost.title + ' · ' + (15 * quantity) + ' мин', stars: boost.stars * quantity,
    grant: { kind: 'boost', key, quantity } };
  if (frame) return { title: frame.title, stars: frame.stars, grant: { kind: 'frame', key } };
  return null;
}

function frameAvailable(state, player, key, now) {
  return !player.frames.includes(key) && !state.userOrders(player.id).some(order =>
    order.key === key && order.checkout && !order.paid && (order.checkoutAt ?? order.expires) + checkoutHold > now);
}

export function createOrder(state, player, body, now = Date.now()) {
  const quantity = quantityOf(body.quantity);
  const product = purchase(body.key, quantity);
  check(product && (product.grant.kind === 'boost' || quantity === 1), 'Товар или количество недоступны');
  if (product.grant.kind === 'frame') check(frameAvailable(state, player, body.key, now), 'Рамка уже куплена или ожидает оплаты');
  if (player.terms?.version !== termsVersion) {
    check(body.termsVersion === termsVersion, 'Примите условия покупок', 409);
    player.terms = { version: termsVersion, at: now };
  }
  const open = state.userOrders(player.id).filter(order => !order.checkout && !order.paid);
  for (const old of open) if (old.expires <= now) delete state.orders[old.id];
  check(open.filter(order => order.expires > now).length < 20, 'Слишком много открытых счетов. Оплатите существующий или дождитесь его истечения', 429);
  const order = { ...product, id: randomUUID(), user: player.id, key: body.key, createdAt: now, expires: now + invoiceDuration };
  state.orders[order.id] = order;
  return order;
}

export function validateOrder(state, data, user) {
  const order = typeof data.invoice_payload === 'string' ? state.orders[data.invoice_payload] : null;
  return order && order.user === String(user) && data.currency === 'XTR' && data.total_amount === order.stars ? order : null;
}

export function reserveCheckout(state, data, user, now = Date.now()) {
  const order = validateOrder(state, data, user);
  if (!order || order.paid || typeof data.id !== 'string' || !data.id) return false;
  if (order.checkout) return order.checkout === data.id;
  if (order.expires <= now) return false;
  if (order.grant?.kind === 'frame' && !frameAvailable(state, state.players[order.user], order.key, now)) return false;
  order.checkout = data.id;
  order.checkoutAt = now;
  return true;
}

const legacyGrant = order => order.amount
  ? { kind: 'credits', amount: order.amount } : { kind: 'legacy', key: order.key };

export function confirmPayment(state, data, user, now = Date.now()) {
  const order = validateOrder(state, data, user);
  const charge = data.telegram_payment_charge_id;
  if (!order?.checkout || order.paid || typeof charge !== 'string' || !charge || state.charges[charge]) return false;
  const player = state.players[order.user];
  const grant = order.grant ?? legacyGrant(order);
  if (grant.kind === 'credits') player.balance += grant.amount;
  else if (grant.kind === 'boost') extendBoost(player, grant.key, grant.quantity, now, order.id);
  else if (grant.kind === 'frame') {
    if (!player.frames.includes(grant.key)) player.frames.push(grant.key);
  } else player.boosts[grant.key] = (player.boosts[grant.key] ?? 0) + 1;
  order.paid = charge;
  order.paidAt = now;
  state.charges[charge] = order.id;
  return true;
}

export function refundPayment(state, data, now = Date.now()) {
  const { telegram_payment_charge_id: charge, invoice_payload: payload } = data;
  if (typeof charge !== 'string' || !charge) return false;
  const order = state.orders[state.charges[charge]];
  if (!order || order.id !== payload || order.paid !== charge || order.refundedAt !== undefined ||
      data.currency !== 'XTR' || data.total_amount !== order.stars) return false;
  const player = state.players[order.user];
  const grant = order.grant ?? legacyGrant(order);
  if (grant.kind === 'credits') player.balance -= grant.amount;
  else if (grant.kind === 'boost') revokeBoost(player, grant.key, order.id, now);
  else if (grant.kind === 'frame') {
    const anotherPurchase = state.userOrders(player.id).some(item =>
      item.id !== order.id && item.key === grant.key && item.paid && item.refundedAt === undefined);
    if (!anotherPurchase) {
      player.frames = player.frames.filter(key => key !== grant.key);
      if (player.frame === grant.key) player.frame = 'steel';
    }
  } else player.boosts[grant.key] = Math.max(0, (player.boosts[grant.key] ?? 0) - 1);
  order.refundedAt = now;
  return true;
}

export function paymentSummary(state) {
  const items = Object.values(state.orders).filter(order => order.paid);
  const refunded = items.filter(order => order.refundedAt !== undefined);
  const total = orders => orders.reduce((sum, order) => sum + order.stars, 0);
  const bySku = new Map();
  for (const order of items) {
    const row = bySku.get(order.key) ?? { key: order.key, count: 0, net: 0 };
    row.count++;
    row.net += order.refundedAt === undefined ? order.stars : 0;
    bySku.set(order.key, row);
  }
  return { count: items.length, payers: new Set(items.map(order => order.user)).size,
    gross: total(items), refunds: total(refunded), net: total(items) - total(refunded), bySku: [...bySku.values()] };
}
