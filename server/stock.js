import { randomUUID } from 'node:crypto';
import { marketCatalog, rarities } from '../src/catalog.js';

const hour = 3600000;
const cycleAt = now => Math.floor(now / hour) * hour;

export function restock(state, now = Date.now()) {
  const cycle = cycleAt(now);
  if (state.meta.stockCycle === undefined || state.meta.stockCycle < cycle) {
    for (const offer of marketCatalog) state.stock[offer.key] = { left: offer.stock };
    state.meta.stockCycle = cycle;
  }
  return state.meta.stockCycle;
}

export function marketStock(state, now, player) {
  const cycle = restock(state, now);
  const receipts = player?.stockPurchases?.cycle === cycle ? Object.values(player.stockPurchases.receipts) : [];
  return { cycle, nextRestock: cycle + hour,
    offers: marketCatalog.map(offer => ({ ...offer, left: state.stock[offer.key]?.left ?? 0,
      bought: receipts.filter(receipt => receipt.key === offer.key).length })) };
}

export function buyStock(state, player, body, now, check, debit) {
  const cycle = restock(state, now);
  const offer = marketCatalog.find(item => item.key === body.key);
  check(offer, 'Товар недоступен', 404);
  check(typeof body.requestId === 'string' && /^[a-f0-9-]{36}$/i.test(body.requestId), 'Некорректный идентификатор покупки');
  const purchases = player.stockPurchases?.cycle === cycle ? player.stockPurchases : { cycle, receipts: {} };
  const duplicate = purchases.receipts[body.requestId];
  if (duplicate) {
    check(duplicate.key === body.key && body.cycle === cycle, 'Покупка уже обработана', 409);
    return duplicate;
  }
  check(body.cycle === cycle && body.price === offer.price, 'Поставка обновилась. Проверьте цену и остаток', 409);
  const stock = state.stock[offer.key];
  check(stock?.left > 0, 'Товар закончился до следующей поставки', 409);
  const count = Object.values(purchases.receipts).filter(receipt => receipt.key === offer.key).length;
  check(count < offer.limit, 'Ваш лимит на эту поставку исчерпан', 409);
  debit(player, offer.price);
  stock.left--;
  const plate = { ...offer.plate, id: randomUUID(), at: now, owner: player.id, value: rarities[offer.plate.tier].value };
  state.plates[plate.id] = plate;
  const receipt = { key: offer.key, plateId: plate.id };
  purchases.receipts[body.requestId] = receipt;
  player.stockPurchases = purchases;
  return receipt;
}
