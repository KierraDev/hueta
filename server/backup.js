import { backup, DatabaseSync } from 'node:sqlite';
import { mkdirSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const source = resolve(process.env.DATA_PATH || 'data/game.sqlite');
if (!process.argv[2]) throw new Error('Укажите новый файл копии: npm run backup -- data/backups/game-YYYY-MM-DD.sqlite');
const target = resolve(process.argv[2]);
if (source === target) throw new Error('Путь копии совпадает с базой');
const db = new DatabaseSync(source, { readOnly: true });
try {
  mkdirSync(dirname(target), { recursive: true });
  closeSync(openSync(target, 'wx', 0o600));
  try {
    await backup(db, target);
  } catch (error) {
    unlinkSync(target);
    throw error;
  }
  console.log('Резервная копия сохранена:', target);
} finally {
  db.close();
}
