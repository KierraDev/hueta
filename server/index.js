import express from 'express';
import { accessSync } from 'node:fs';
import { resolve } from 'node:path';
import { check, demo, mutate, player, profile, reward, settle, snapshot, store } from './game.js';
import { createOrder } from './payments.js';
import { restock } from './stock.js';
import { purchaseTerms } from './terms.js';
import { poll, subscribed, telegramApi, verifyInit } from './telegram.js';

const token = process.env.BOT_TOKEN?.trim();
const preview = !token;
const url = process.env.MINI_APP_URL?.trim();
const dev = process.argv.includes('--dev');
const production = process.env.NODE_ENV === 'production';
const support = process.env.SUPPORT_CONTACT?.trim();
if (production && (!token || !support || dev)) throw new Error('Production требует BOT_TOKEN, SUPPORT_CONTACT и собранный frontend');
if (!preview && (!url || new URL(url).protocol !== 'https:')) throw new Error('Для бота задайте HTTPS MINI_APP_URL');
if (!dev) accessSync(resolve('dist/index.html'));
const transaction = store(process.env.DATA_PATH || (preview ? 'data/preview.sqlite' : 'data/game.sqlite'));
const api = token ? telegramApi(token) : null;
const bot = api ? await api('getMe') : null;
if (api && (await api('getWebhookInfo')).url) throw new Error('Отключите существующий вебхук бота перед запуском polling');
const botUsername = bot?.username ?? null;
const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => {
  transaction(state => state.meta.offset);
  res.json({ ok: true });
});
app.get('/terms', (_req, res) => res.type('text/plain').send(purchaseTerms + (support ? '\n\nПоддержка: ' + support : '')));
app.use('/api', express.json({ limit: '16kb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  req.identity = preview ? { id: 'preview-' + (req.get('X-Preview-ID')?.match(/^[a-f0-9-]{36}$/i)?.[0] ?? 'local'), first_name: 'Водитель' }
    : verifyInit(req.get('X-Telegram-Init') ?? '', token);
  next();
});

const withPlayer = (req, fn) => transaction(state => {
  settle(state);
  const current = player(state, req.identity);
  if (preview) demo(state);
  return fn(state, current);
});

app.get('/api/state', (req, res) => res.json(withPlayer(req, (state, p) => ({ ...snapshot(state, p), preview, botUsername }))));
app.get('/api/profile/:id', (req, res) => {
  res.json(withPlayer(req, state => {
    const p = Object.hasOwn(state.players, req.params.id) ? state.players[req.params.id] : null;
    check(p, 'Игрок не найден', 404);
    return profile(state, p);
  }));
});
app.post('/api/action/:action', async (req, res) => {
  const body = req.body ?? {};
  const { action } = req.params;
  if (action === 'claim') {
    const task = withPlayer(req, (state, p) => {
      const match = snapshot(state, p).tasks.find(item => item.id === body.id);
      check(match && !match.claimed, 'Задание уже выполнено или недоступно', 409);
      return match;
    });
    if (!preview) {
      const eligible = await subscribed(api, task, req.identity.id).catch(() => {
        check(false, 'Проверка канала недоступна. Попробуйте позже', 503);
      });
      check(eligible, 'Сначала подпишитесь на канал');
    }
    return res.json(withPlayer(req, (state, p) => {
      reward(state, p, task);
      return snapshot(state, p);
    }));
  }
  if (action === 'invoice') {
    check(!preview, 'Покупки Stars доступны в Telegram');
    const order = withPlayer(req, (state, p) => createOrder(state, p, body));
    const link = await api('createInvoiceLink', { title: order.title, description: 'Цифровой товар в игре NomeroBlat. Условия доступны в Mini App и через /terms.',
      payload: order.id, currency: 'XTR', prices: [{ label: order.title, amount: order.stars }] });
    return res.json({ link });
  }
  const answer = withPlayer(req, (state, p) => {
    const result = mutate(state, p, action, body);
    return { ...snapshot(state, p), result };
  });
  res.json(answer);
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Действие недоступно' }));
app.use('/api', (error, _req, res, _next) => {
  if (!error.status) console.error(error.telegramCode ? error.message : error.name);
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Сервер временно недоступен' });
});
if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve('dist')));
  app.get('/', (_req, res) => res.sendFile(resolve('dist/index.html')));
}
const port = Number(process.env.PORT || 5173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT должен быть целым числом от 1 до 65535');
const maintain = () => transaction(state => { settle(state); restock(state); });
maintain();
const timer = setInterval(() => {
  try { maintain(); } catch (error) { console.error('Фоновая обработка:', error.name); }
}, 15000).unref();
const server = app.listen(port, preview ? '127.0.0.1' : '0.0.0.0', () => console.log('NomeroBlat · http://localhost:' + port));
const stop = () => {
  clearInterval(timer);
  server.close(() => { transaction.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
if (token) {
  const settings = { url, bot, support, admins: new Set((process.env.ADMIN_IDS || '').split(',').map(id => id.trim())) };
  poll(api, transaction, settings).catch(error => {
    console.error('Бот не запустился:', error.telegramCode ?? error.name);
    process.exitCode = 1;
    process.exit();
  });
}
