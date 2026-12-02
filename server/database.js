import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const collections = ['players', 'plates', 'lots', 'tasks', 'orders', 'charges', 'stock'];
const references = { plates: 'owner', lots: 'plate', orders: 'user' };
const fieldValue = (kind, body) => references[kind] ? String(body[references[kind]]) : null;
const endsAt = (kind, body) => kind === 'lots' && body.ends > 0 ? body.ends : null;

export function store(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) throw new Error('Версия схемы SQLite новее этой сборки');

  db.exec(`
    CREATE TABLE IF NOT EXISTS records (
      kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
      reference TEXT, ends INTEGER, PRIMARY KEY (kind, id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS records_by_reference ON records(kind, reference) WHERE reference IS NOT NULL;
    CREATE INDEX IF NOT EXISTS auction_expiry ON records(kind, ends) WHERE ends IS NOT NULL;
  `);
  const read = db.prepare('SELECT body FROM records WHERE kind = ? AND id = ?');
  const keys = db.prepare('SELECT id FROM records WHERE kind = ? ORDER BY rowid');
  const byReference = db.prepare('SELECT id FROM records WHERE kind = ? AND reference = ?');
  const dueLots = db.prepare("SELECT id FROM records WHERE kind = 'lots' AND ends <= ?");
  const write = db.prepare(`INSERT INTO records(kind,id,body,reference,ends) VALUES(?,?,?,?,?)
    ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body, reference=excluded.reference, ends=excluded.ends`);
  const remove = db.prepare('DELETE FROM records WHERE kind = ? AND id = ?');
  const save = (kind, id, value, raw = JSON.stringify(value)) => write.run(kind, id, raw, fieldValue(kind, value), endsAt(kind, value));

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const maps = new Map();
      function readCollection(kind) {
        const cache = new Map();
        const get = id => {
          if (!cache.has(id)) {
            const original = read.get(kind, id)?.body;
            cache.set(id, { original, value: original === undefined ? undefined : JSON.parse(original) });
          }
          return cache.get(id);
        };
        const matching = (rows, predicate) => {
          const ids = new Set(rows.map(row => row.id));
          for (const id of cache.keys()) ids.add(id);
          return [...ids].map(id => get(id).value).filter(value => value !== undefined && predicate(value));
        };
        const items = new Proxy(Object.create(null), {
          get: (_obj, id) => typeof id === 'string' ? get(id).value : undefined,
          set: (_obj, id, value) => { get(id).value = value; return true; },
          deleteProperty: (_obj, id) => { get(id).value = undefined; return true; },
          getOwnPropertyDescriptor: (_obj, id) => get(id).value === undefined ? undefined : { enumerable: true, configurable: true },
          ownKeys: () => [...new Set([...keys.all(kind).map(row => row.id), ...cache.keys()])]
            .filter(id => get(id).value !== undefined),
        });
        maps.set(kind, cache);
        return { items, matching };
      }
      const groups = Object.fromEntries([...collections, 'meta'].map(kind => [kind, readCollection(kind)]));
      const state = Object.fromEntries(collections.map(kind => [kind, groups[kind].items]));
      state.meta = groups.meta.items;
      state.ownedPlates = id => groups.plates.matching(byReference.all('plates', id), plate => plate.owner === id);
      state.userOrders = id => groups.orders.matching(byReference.all('orders', id), order => order.user === id);
      state.listingFor = id => groups.lots.matching(byReference.all('lots', id), lot => lot.plate === id)[0];
      state.expiredLots = now => groups.lots.matching(dueLots.all(now), lot => lot.ends > 0 && lot.ends <= now);
      const result = fn(state);
      if (typeof result?.then === 'function') throw new TypeError('SQLite transaction must be synchronous');
      for (const [kind, cache] of maps) {
        for (const [id, { original, value }] of cache) {
          const raw = JSON.stringify(value);
          if (raw === original) continue;
          if (raw === undefined) remove.run(kind, id);
          else save(kind, id, value, raw);
        }
      }
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  if (version === 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (db.prepare('PRAGMA user_version').get().user_version === 0) {
        const legacyTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='game'").get();
        const row = legacyTable && db.prepare('SELECT body FROM game WHERE id=1').get();
        const previous = row ? JSON.parse(row.body) : {};
        for (const kind of collections) {
          for (const [id, value] of Object.entries(previous[kind] ?? {})) save(kind, id, value);
        }
        save('meta', 'offset', previous.offset ?? 0);
        if (previous.previewSeeded) save('meta', 'previewSeeded', true);
        db.exec('PRAGMA user_version = 1');
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      db.close();
      throw error;
    }
  }
  transaction.close = () => db.close();
  return transaction;
}
