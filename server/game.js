import { randomInt, randomUUID } from 'node:crypto';
import { bonuses, boosters, buybackPrice, countries, frames, garageBonus, rarities, rarityWeights, spinPrice, termsVersion } from '../src/catalog.js';
import { boostEnds, extendBoost } from './boosts.js';
import { buyStock, marketStock } from './stock.js';

export { store } from './database.js';

export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function quantityOf(value = 1) {
  check(Number.isSafeInteger(value) && value >= 1 && value <= 10, 'Количество должно быть от 1 до 10');
  return value;
}

export function player(state, identity) {
  const id = String(identity.id);
  const name = [identity.first_name, identity.last_name].filter(Boolean).join(' ').slice(0, 100) || 'Водитель';
  const p = state.players[id] ??= { id, balance: 2500, garage: [], boosts: { luck: 0, speed: 0, sale: 0 },
    frame: 'steel', frames: ['steel'], claims: {}, spins: 0, nextSpin: 0, recent: [] };
  p.name = name;
  if (Object.hasOwn(identity, 'username')) p.username = identity.username || null;
  return p;
}

const owned = (state, id) => state.ownedPlates(id);
const debit = (p, amount) => {
  check(p.balance >= amount, 'Не хватает игровых рублей');
  p.balance -= amount;
};

export function settle(state, now = Date.now()) {
  for (const lot of state.expiredLots(now)) {
    if (lot.bidder) {
      state.players[lot.seller].balance += lot.price;
      state.plates[lot.plate].owner = lot.bidder;
    }
    delete state.lots[lot.id];
  }
}

export function profile(state, p, now = Date.now()) {
  const plates = owned(state, p.id);
  return { id: p.id, name: p.name, username: p.username ?? null, skin: p.skin ?? null, spins: p.spins, frame: p.frame,
    collections: plates.length, showcased: p.garage.map(id => state.plates[id]).filter(Boolean),
    bonuses: bonuses(p, plates, boostEnds(p), now) };
}

export function snapshot(state, p, now = Date.now()) {
  const active = Object.values(state.tasks).filter(task => task.active)
    .map(task => ({ ...task, claimed: Boolean(p.claims[task.id]) }));
  const tasks = [...active.filter(t => t.claimed), ...active.filter(t => !t.claimed).slice(0, 3)];
  const lots = Object.values(state.lots).map(lot => ({
    ...lot, plate: state.plates[lot.plate], sellerName: state.players[lot.seller].name, sellerUsername: state.players[lot.seller].username ?? null,
  }));
  return { me: { ...profile(state, p, now), balance: p.balance, frames: p.frames, boosts: p.boosts,
    boostEnds: boostEnds(p), acceptedTerms: p.terms?.version === termsVersion,
    nextSpin: p.nextSpin, recent: p.recent }, inventory: owned(state, p.id), tasks, lots,
    market: marketStock(state, now, p), serverTime: now };
}

function roll(country, luck, rng) {
  const config = countries[country];
  const weights = rarityWeights(luck);
  let draw = rng(10000);
  const tier = weights.findIndex(weight => (draw -= weight) < 0);
  const alphabet = country === 'RU' ? 'АВЕКМНОРСТУХ' : 'ABCEHKMOPTXY';
  const repeatDigit = tier === 5 ? '7' : '123456789'[rng(9)];
  const repeatLetter = tier === 5 && country === 'RU' ? 'Р' : alphabet[rng(alphabet.length)];
  const format = country === 'AE' ? 'D'.repeat([5, 5, 5, 4, 3, 2][tier]) : config.format;
  let digits = format.match(/D/g).length;
  const serial = format.replace(/[LD]/g, symbol => {
    if (symbol === 'L') return tier >= 4 ? repeatLetter : alphabet[rng(alphabet.length)];
    digits--;
    if (tier >= 3) return repeatDigit;
    if (tier === 2 && digits % 2 === 0) return repeatDigit;
    return String(rng(10));
  });
  const region = tier === 5 && country === 'RU' ? '777' : config.region.length ? config.region[rng(config.region.length)] : '';
  return { country, serial, region, tier, value: rarities[tier].value };
}

export function mutate(state, p, action, body, now = Date.now(), rng = randomInt) {
  settle(state, now);
  const plate = Object.hasOwn(state.plates, body.id) ? state.plates[body.id] : null;
  const listing = plate ? state.listingFor(body.id) : null;
  const ownedPlate = () => check(plate?.owner === p.id && !listing, 'Номер недоступен');
  switch (action) {
    case 'spin': {
      check(typeof body.country === 'string' && Object.hasOwn(countries, body.country), 'Выберите страну');
      check(now >= p.nextSpin, 'Дождитесь окончания прокрутки', 429);
      debit(p, spinPrice);
      const { luck, speed } = bonuses(p, owned(state, p.id), boostEnds(p), now);
      const result = { ...roll(body.country, luck, rng), owner: p.id, id: randomUUID(), at: now };
      state.plates[result.id] = result;
      p.recent = [result, ...p.recent].slice(0, 8);
      p.spins++;
      p.nextSpin = now + Math.round(1600 / (1 + speed / 100));
      return result;
    }
    case 'garage':
      ownedPlate();
      if (p.garage.includes(plate.id)) {
        p.garage = p.garage.filter(id => id !== plate.id);
      } else {
        check(p.garage.length < 3, 'В гараже доступно три места');
        p.garage.push(plate.id);
      }
      break;
    case 'scrap':
      ownedPlate();
      p.garage = p.garage.filter(id => id !== plate.id);
      p.balance += buybackPrice(plate, bonuses(p, [], boostEnds(p), now).sale);
      delete state.plates[plate.id];
      break;
    case 'list': {
      ownedPlate();
      const price = body.price;
      check(Number.isSafeInteger(price) && price >= 100 && price <= 100000000, 'Цена от 100 до 100 000 000 ₽');
      check(body.kind === 'sale' || body.kind === 'auction', 'Выберите тип лота');
      const duration = body.kind === 'auction' ? body.hours : 0;
      check([0, 1, 6, 24].includes(duration) && (body.kind === 'sale' || duration > 0), 'Выберите срок аукциона');
      const id = randomUUID();
      state.lots[id] = { id, seller: p.id, plate: plate.id, kind: body.kind, price, bidder: null,
        ends: duration ? now + duration * 3600000 : 0 };
      p.garage = p.garage.filter(id => id !== plate.id);
      break;
    }
    case 'appearance': {
      check(['zhiguli', 'supra'].includes(body.skin), 'Машина недоступна');
      p.skin = body.skin;
      break;
    }
    case 'buy':
    case 'bid':
    case 'cancel': {
      const lot = Object.hasOwn(state.lots, body.id) ? state.lots[body.id] : null;
      check(lot, 'Лот уже закрыт', 404);
      if (action === 'cancel') {
        check(lot.seller === p.id && !lot.bidder, 'Лот со ставками снять нельзя');
        delete state.lots[lot.id];
        break;
      }
      check(lot.seller !== p.id, 'Это ваш лот');
      if (action === 'buy') {
        check(lot.kind === 'sale' && body.price === lot.price, 'Цена лота изменилась');
        debit(p, lot.price);
        state.players[lot.seller].balance += lot.price;
        state.plates[lot.plate].owner = p.id;
        delete state.lots[lot.id];
      } else {
        check(lot.kind === 'auction' && lot.bidder !== p.id, 'Ставка недоступна');
        const minimum = lot.price + (lot.bidder ? 100 : 0);
        check(Number.isSafeInteger(body.price) && body.price >= minimum && body.price <= 100000000, 'Минимальная ставка: ' + minimum + ' ₽');
        debit(p, body.price);
        if (lot.bidder) state.players[lot.bidder].balance += lot.price;
        lot.bidder = p.id;
        lot.price = body.price;
      }
      break;
    }
    case 'boost': {
      const boost = boosters.find(item => item.key === body.key);
      check(boost, 'Буст недоступен');
      const quantity = quantityOf(body.quantity);
      debit(p, boost.price * quantity);
      extendBoost(p, boost.key, quantity, now);
      break;
    }
    case 'stock-buy':
      return buyStock(state, p, body, now, check, debit);
    case 'frame': {
      const frame = frames.find(item => item.key === body.key);
      check(frame, 'Рамка недоступна');
      if (!p.frames.includes(frame.key)) {
        check(Number.isSafeInteger(frame.price), 'Рамка доступна за Telegram Stars');
        debit(p, frame.price);
        p.frames.push(frame.key);
      }
      p.frame = frame.key;
      break;
    }
    default:
      check(false, 'Действие недоступно', 404);
  }
  return null;
}

export function reward(state, p, task) {
  const current = state.tasks[task.id];
  check(current?.active && current.reward === task.reward, 'Условия изменились. Обновите задания');
  check(!p.claims[task.id], 'Награда уже получена', 409);
  const available = Object.values(state.tasks).filter(item => item.active && !p.claims[item.id]).slice(0, 3);
  check(available.some(item => item.id === task.id), 'Сначала выполните доступные задания');
  p.claims[task.id] = Date.now();
  p.balance += task.reward;
}

const previewSellers = {
  701: 'garage_m505',
  702: 'plate_a888',
  703: 'collector_777',
};

export function demo(state) {
  if (state.meta.previewSeeded) {
    for (const [id, username] of Object.entries(previewSellers)) {
      const seller = state.players[id];
      if (seller && !seller.username) seller.username = username;
    }
    return;
  }
  state.meta.previewSeeded = true;
  const sample = [
    { serial: 'М 505 КТ', region: '96', tier: 2 },
    { serial: 'А 888 МР', region: '77', tier: 3 },
    { serial: 'Р 777 РР', region: '777', tier: 5 },
  ];
  const ids = ['701', '702', '703'];
  sample.forEach((item, index) => {
    const seller = player(state, { id: ids[index], first_name: ['Ночной гараж', 'Антон', 'Саша'][index], username: previewSellers[ids[index]] });
    const id = 'sample-' + index;
    state.plates[id] ??= { ...item, id, owner: seller.id, country: 'RU', value: rarities[item.tier].value };
    state.lots[id] ??= { id, plate: id, seller: seller.id, kind: index === 1 ? 'auction' : 'sale',
      price: [850, 3200, 29000][index], bidder: null, ends: index === 1 ? Date.now() + 3600000 : 0 };
  });
  ['Новости игры', 'Клуб коллекционеров', 'Торговая площадка'].forEach((name, i) => {
    const id = 'preview-' + i;
    state.tasks[id] ??= { id, name, username: '', active: true, reward: 10000 };
  });
}

export { garageBonus };
