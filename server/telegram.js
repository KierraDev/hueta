import { createHmac, timingSafeEqual } from 'node:crypto';
import { check } from './game.js';
import { confirmPayment, paymentSummary, refundPayment, reserveCheckout } from './payments.js';
import { purchaseTerms } from './terms.js';

export function verifyInit(raw, token, now = Date.now()) {
  const values = new URLSearchParams(raw);
  const hash = values.get('hash') ?? '';
  const time = Number(values.get('auth_date')) * 1000;
  check(/^[a-f0-9]{64}$/.test(hash) && time > now - 86400000 && time < now + 60000,
    'Откройте игру через бота', 401);
  values.delete('hash');
  values.sort();
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const payload = [...values].map(([key, value]) => key + '=' + value).join('\n');
  const expected = createHmac('sha256', secret).update(payload).digest();
  check(timingSafeEqual(Buffer.from(hash, 'hex'), expected), 'Сессия Telegram недействительна', 401);
  const user = JSON.parse(values.get('user') || 'null');
  check(Number.isSafeInteger(user?.id) && user.id > 0, 'Профиль Telegram недоступен', 401);
  return user;
}

export function telegramApi(token) {
  return async (method, body = {}, timeout = 10000) => {
    const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
    });
    const data = await response.json();
    if (!data.ok) throw Object.assign(new Error('Ошибка Telegram: ' + method), { telegramCode: data.error_code });
    return data.result;
  };
}

export async function subscribed(api, task, userId) {
  const member = await api('getChatMember', { chat_id: Number(task.id), user_id: Number(userId) });
  return ['creator', 'administrator', 'member'].includes(member.status) ||
    (member.status === 'restricted' && member.is_member === true);
}

export async function poll(api, transaction, settings) {
  if (settings.url) {
    await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'NomeroBlat', web_app: { url: settings.url } } });
  }
  async function onUpdate(update) {
    const query = update.pre_checkout_query;
    if (query) {
      const ok = transaction(state => reserveCheckout(state, query, query.from.id));
      return api('answerPreCheckoutQuery', { pre_checkout_query_id: query.id, ok,
        ...(ok ? {} : { error_message: 'Счёт устарел. Создайте новый в игровом магазине.' }) }, 5000);
    }
    const commands = { list: '/tasks', add: '/task_add', off: '/task_off' };
    const prompts = {
      add: 'Пришлите канал и награду одним сообщением. Пример: @channel 10000',
      off: 'Пришлите @username канала, задание которого нужно скрыть.',
    };
    const callback = update.callback_query;
    if (callback) {
      await api('answerCallbackQuery', { callback_query_id: callback.id });
      if (!settings.admins.has(String(callback.from.id)) || callback.message?.chat.type !== 'private') return;
      const key = callback.data;
      if (!Object.hasOwn(commands, key)) return;
      if (key !== 'list') {
        return api('sendMessage', { chat_id: callback.message.chat.id, text: prompts[key],
          reply_markup: { force_reply: true, input_field_placeholder: key === 'add' ? '@channel 10000' : '@channel' } });
      }
      update = { message: { ...callback.message, from: callback.from, text: commands[key] } };
    }
    const message = update.message;
    if (!message) return;
    if (message.successful_payment) {
      const confirmed = transaction(state => confirmPayment(state, message.successful_payment, message.from.id));
      if (!confirmed) console.warn('Telegram payment not applied', update.update_id);
      return;
    }
    if (message.refunded_payment) {
      transaction(state => refundPayment(state, message.refunded_payment));
      return;
    }
    if (message.chat.type !== 'private') return;
    const repliedPrompt = message.reply_to_message?.from?.id === settings.bot.id
      ? Object.keys(prompts).find(key => prompts[key] === message.reply_to_message.text) : undefined;
    const input = (repliedPrompt ? commands[repliedPrompt] + ' ' + (message.text ?? '') : message.text ?? '').trim();
    const [rawCommand, username, amount] = input.split(/\s+/);
    const cmd = rawCommand.split('@', 1)[0];
    const send = (text, extra = {}) => api('sendMessage', { chat_id: message.chat.id, text, ...extra });
    if (cmd === '/start') {
      return send('NomeroBlat — коллекция игровых автономеров. Открывай гараж и крути номера!', settings.url ? {
        reply_markup: { inline_keyboard: [[{ text: 'Открыть гараж', web_app: { url: settings.url } }]] },
      } : {});
    }
    if (cmd === '/terms') return send(purchaseTerms);
    if (cmd === '/paysupport' || cmd === '/support') return send('По вопросам покупок: ' + (settings.support || 'обратитесь к владельцу игры.') + ' Укажите номер операции из квитанции Telegram.');
    if (!settings.admins.has(String(message.from.id))) return;
    if (cmd === '/admin') return send('Каналы и награды. Бот должен быть администратором канала.', {
      reply_markup: { inline_keyboard: [
        [{ text: 'Добавить канал / изменить награду', callback_data: 'add' }],
        [{ text: 'Список каналов', callback_data: 'list' }, { text: 'Скрыть задание', callback_data: 'off' }],
      ] },
    });
    if (cmd === '/sales') {
      const report = transaction(paymentSummary);
      return send('За всё время: ' + report.count + ' платежей, ' + report.payers + ' покупателей. Начислено ' + report.gross +
        ' XTR, возвращено ' + report.refunds + ' XTR, итог ' + report.net + ' XTR до сборов.' +
        report.bySku.map(row => '\n' + row.key + ': ' + row.count + ' покупок, ' + row.net + ' XTR').join(''));
    }
    if (cmd === '/refund') {
      if (!username) return send('Укажите идентификатор: /refund <charge_id>');
      const order = transaction(state => state.orders[state.charges[username]]);
      if (!order) return send('Платёж не найден');
      if (order.refundedAt !== undefined) return send('Платёж уже возвращён');
      try {
        await api('refundStarPayment', { user_id: Number(order.user), telegram_payment_charge_id: order.paid });
      } catch {
        return send('Telegram не подтвердил возврат. Проверьте операцию в истории Stars перед повтором.');
      }
      transaction(state => refundPayment(state, { invoice_payload: order.id, currency: 'XTR',
        total_amount: order.stars, telegram_payment_charge_id: order.paid }));
      return send('Возврат подтверждён.');
    }
    if (cmd === '/tasks') {
      const list = transaction(state => Object.values(state.tasks).map(task => '@' + task.username + ' — ' + task.reward + ' ₽ · ' + (task.active ? 'активно' : 'скрыто')));
      return send(list.join('\n').slice(0, 4000) || 'Каналы ещё не добавлены');
    }
    if (cmd === '/task_add' || cmd === '/task_off') {
      if (!/^@[a-zA-Z0-9_]{5,32}$/.test(username ?? '')) return send('Укажите публичный канал по @username');
      if (cmd === '/task_off') {
        const found = transaction(state => {
          const task = Object.values(state.tasks).find(t => t.username.toLowerCase() === username.slice(1).toLowerCase());
          if (task) task.active = false;
          return Boolean(task);
        });
        return send(found ? 'Задание скрыто.' : 'Канал отсутствует в списке.');
      }
      const reward = Number(amount);
      if (!Number.isSafeInteger(reward) || reward < 1 || reward > 1000000) return send('Укажите целую награду от 1 до 1 000 000 ₽.');
      let chat;
      try {
        chat = await api('getChat', { chat_id: username });
        const member = await api('getChatMember', { chat_id: chat.id, user_id: settings.bot.id });
        if (chat.type !== 'channel' || !['creator', 'administrator'].includes(member.status)) throw new Error();
      } catch {
        return send('Проверьте @username и назначьте бота администратором канала.');
      }
      transaction(state => {
        for (const task of Object.values(state.tasks)) {
          if (task.id !== String(chat.id) && task.username.toLowerCase() === chat.username.toLowerCase()) task.active = false;
        }
        state.tasks[chat.id] = { id: String(chat.id), username: chat.username, name: chat.title, active: true, reward };
      });
      return send('Задание сохранено. Награда — ' + reward + ' ₽.');
    }
  }

  async function handle(update) {
    try {
      await onUpdate(update);
    } catch (error) {
      if (error.telegramCode !== 400 && error.telegramCode !== 403) throw error;
      console.error('Ошибка обработки обновления Telegram', update.update_id, error.message);
    }
  }

  for (;;) {
    try {
      const offset = transaction(state => state.meta.offset);
      const updates = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'pre_checkout_query', 'callback_query'] }, 32000);
      await Promise.all(updates.filter(update => update.pre_checkout_query).map(handle));
      for (const update of updates) {
        if (!update.pre_checkout_query) await handle(update);
        transaction(state => { state.meta.offset = update.update_id + 1; });
      }
    } catch (error) {
      console.error('Telegram polling:', error.telegramCode ?? error.name);
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}
