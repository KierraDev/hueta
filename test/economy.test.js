import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { boostDurationMs as slice, buybackPrice, marketCatalog, rarities, rarityWeights, spinPrice, termsVersion } from '../src/catalog.js';
import { mutate, player, reward, settle, snapshot, store } from '../server/game.js';
import { confirmPayment, createOrder, paymentSummary, refundPayment, reserveCheckout } from '../server/payments.js';
import { marketStock } from '../server/stock.js';

const hour = 3600000;
const start = 1000 * hour;
const identity = (id = 1) => ({ id, first_name: 'Player ' + id });
const fund = (state, id, balance = 100000) => Object.assign(player(state, identity(id)), { balance });
const stockRequest = (offer, cycle = start) => ({ cycle, price: offer.price, key: offer.key, requestId: randomUUID() });
function memory(t) {
  const tx = store(':memory:');
  t.after(() => tx.close());
  return tx;
}
function pay(state, p, key, time, quantity = 1, charge = randomUUID()) {
  const order = createOrder(state, p, { key, quantity, termsVersion }, time);
  const event = { id: randomUUID(), invoice_payload: order.id, currency: 'XTR',
    total_amount: order.stars, telegram_payment_charge_id: charge };
  assert.equal(confirmPayment(state, event, p.id, time), false);
  assert.equal(reserveCheckout(state, event, p.id, time), true);
  assert.equal(confirmPayment(state, event, p.id, time), true);
  return { order, event };
}

test('hourly supply persists, prevents oversell and starts one fresh cycle after downtime', t => {
  const dir = mkdtempSync(join(tmpdir(), 'nomeroblat-stock-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'game.sqlite');
  const offer = marketCatalog.at(-1);
  let tx = store(dbPath);
  const first = stockRequest(offer);
  tx(state => {
    const p = fund(state, 1);
    const receipt = mutate(state, p, 'stock-buy', first, start);
    assert.deepEqual(mutate(state, p, 'stock-buy', first, start + 1), receipt);
    assert.equal(p.balance, 100000 - offer.price);
    assert.equal(snapshot(state, p, start).market.offers.at(-1).bought, 1);
    assert.throws(() => mutate(state, p, 'stock-buy', stockRequest(offer), start), { status: 409 });
  });
  tx.close();
  tx = store(dbPath);
  try {
    assert.equal(tx(state => marketStock(state, start + hour - 1).offers.at(-1).left), offer.stock - 1);
    for (let id = 2; id <= offer.stock; id++) tx(state => mutate(state, fund(state, id), 'stock-buy', stockRequest(offer), start));
    assert.throws(() => tx(state => mutate(state, fund(state, 99), 'stock-buy', stockRequest(offer), start)), { status: 409 });
    assert.equal(tx(state => marketStock(state, start + 4 * hour).offers.at(-1).left), offer.stock);
    assert.throws(() => tx(state => mutate(state, fund(state, 99), 'stock-buy', first, start + 4 * hour)), { status: 409 });
    assert.equal(tx(state => marketStock(state, start + 4 * hour).nextRestock), start + 5 * hour);
  } finally { tx.close(); }
});

test('one boost effect, duration extends in a batch and on a second purchase', t => {
  const tx = memory(t);
  tx(state => {
    const p = fund(state, 1);
    p.boosts.luck = 2;
    mutate(state, p, 'boost', { key: 'luck', quantity: 2 }, start);
    assert.equal(snapshot(state, p, start).me.boostEnds.luck, start + 2 * slice);
    mutate(state, p, 'boost', { key: 'luck' }, start + 20);
    const me = snapshot(state, p, start + 40).me;
    assert.equal(me.boostEnds.luck, start + 3 * slice);
    assert.equal(me.bonuses.luck, 7);
    assert.equal(snapshot(state, p, start + 3 * slice).me.bonuses.luck, 2);
    mutate(state, p, 'boost', { key: 'luck' }, start + 4 * slice);
    assert.equal(snapshot(state, p, start + 4 * slice).me.boostEnds.luck, start + 5 * slice);
    assert.throws(() => mutate(state, p, 'boost', { key: 'luck', quantity: 0 }, start), { status: 400 });
    assert.throws(() => mutate(state, p, 'boost', { key: 'luck', quantity: 11 }, start), { status: 400 });
  });
});

test('receipts are bound to player and amount, credit once, and refund only their unused boost time', t => {
  const tx = memory(t);
  tx(state => {
    const p = fund(state, 1);
    assert.throws(() => createOrder(state, p, { key: 'luck', quantity: 2 }, start), { status: 409 });
    const first = pay(state, p, 'luck', start, 2);
    assert.equal(first.order.stars, 38);
    assert.equal(reserveCheckout(state, first.event, 2, start), false);
    assert.equal(reserveCheckout(state, { ...first.event, total_amount: 1 }, p.id, start), false);
    assert.equal(confirmPayment(state, first.event, p.id, start), false);
    const second = pay(state, p, 'luck', start + 1);
    assert.equal(snapshot(state, p, start).me.boostEnds.luck, start + 3 * slice);
    assert.equal(refundPayment(state, first.event, start + slice), true);
    assert.equal(refundPayment(state, first.event, start + slice), false);
    assert.equal(snapshot(state, p, start + slice).me.boostEnds.luck, start + 2 * slice);
    assert.equal(snapshot(state, p, start + slice).me.bonuses.luck, 5);
    assert.equal(paymentSummary(state).net, second.order.stars);
  });
});

test('cosmetics are fixed Stars purchases, and a refund revokes the owned and selected frame', t => {
  const tx = memory(t);
  tx(state => {
    const p = fund(state, 1);
    assert.throws(() => mutate(state, p, 'frame', { key: 'carbon' }, start), { status: 400 });
    const paid = pay(state, p, 'carbon', start);
    assert.throws(() => createOrder(state, p, { key: 'carbon' }, start), { status: 400 });
    mutate(state, p, 'frame', { key: 'carbon' }, start);
    assert.equal(p.frame, 'carbon');
    assert.equal(refundPayment(state, paid.event, start + 1), true);
    assert.equal(p.frame, 'steel');
    assert.equal(p.frames.includes('carbon'), false);
  });
});

test('legacy DB migration and live backup preserve orders, indexed inventory and offset', t => {
  const dir = mkdtempSync(join(tmpdir(), 'nomeroblat-migrate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'legacy.sqlite');
  const copy = join(dir, 'backup.sqlite');
  const legacy = new DatabaseSync(path);
  const old = { players: { 1: { id: '1', name: 'Test', balance: 123, garage: ['p1'], boosts: { luck: 3, sale: 0, speed: 0 }, frame: 'steel', frames: ['steel'], claims: {}, spins: 1, nextSpin: 0, recent: [] } },
    plates: { p1: { id: 'p1', owner: '1', tier: 2, value: 950 } }, offset: 75,
    orders: { old: { id: 'old', user: '1', key: 'luck', stars: 19, expires: start, checkout: 'old-checkout' } } };
  legacy.exec('CREATE TABLE game (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  legacy.prepare('INSERT INTO game VALUES (1, ?)').run(JSON.stringify(old));
  legacy.close();
  const tx = store(path);
  try {
    tx(state => {
      assert.equal(state.meta.offset, 75);
      assert.equal(snapshot(state, state.players['1'], start).inventory[0].id, 'p1');
      assert.equal(confirmPayment(state, { invoice_payload: 'old', currency: 'XTR', total_amount: 19,
        telegram_payment_charge_id: 'charge-legacy' }, 1, start), true);
      assert.equal(state.players['1'].boosts.luck, 4);
    });
    const copied = spawnSync(process.execPath, ['server/backup.js', copy], { env: { ...process.env, DATA_PATH: path } });
    assert.equal(copied.status, 0, copied.stderr.toString());
    const restored = store(copy);
    try {
      restored(state => {
        assert.equal(state.meta.offset, 75);
        assert.equal(state.players['1'].balance, 123);
        assert.equal(state.charges['charge-legacy'], 'old');
      });
    } finally { restored.close(); }
  } finally { tx.close(); }
});

test('existing marketplace and task rewards still transfer atomically', t => {
  const tx = memory(t);
  tx(state => {
    const seller = fund(state, 1);
    const buyer = fund(state, 2);
    const task = { id: '1', active: true, reward: 1000 };
    state.tasks[task.id] = task;
    reward(state, seller, task);
    assert.throws(() => reward(state, seller, task), { status: 409 });
    const plate = mutate(state, seller, 'spin', { country: 'RU' }, start, n => n - 1);
    mutate(state, seller, 'list', { id: plate.id, kind: 'auction', price: 500, hours: 1 }, start);
    const [lot] = Object.values(state.lots);
    mutate(state, buyer, 'bid', { id: lot.id, price: 500 }, start + 1);
    settle(state, start + hour);
    assert.equal(state.ownedPlates(buyer.id)[0].id, plate.id);
    assert.equal(seller.balance, 101000);
    assert.equal(buyer.balance, 99500);
  });
});

test('guaranteed buyback remains below the spin price in expectation at maximum supported odds', () => {
  const expected = rarityWeights(35).reduce((sum, weight, tier) =>
    sum + weight * buybackPrice({ value: rarities[tier].value, tier }, 32) / 10000, 0);
  assert.ok(expected < spinPrice);
});
