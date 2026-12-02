import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, ArrowUpRight, CarFront, Check, ChevronDown, CircleHelp, Clock3, Coins, Crosshair, Flag, Gavel, Globe2, History, Maximize, Package, Plus, RotateCw, Shield, ShoppingBag, Sparkles, Star, Tag, Target, UserRound, Wallet, X, Zap } from 'lucide-react';
import '@fontsource-variable/roboto-flex';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/noto-sans-arabic/arabic-800.css';
import '@fontsource/oswald/700.css';
import ShinyText from './ShinyText.jsx';
import Plate from './Plate.jsx';
import { useMaterialMotion } from './materialMotion.js';
import { bonuses, boosters, buybackPrice, countries, frames, garageBonus, money, packs, rarities, rarityWeights, spinPrice, termsVersion } from './catalog.js';
import './style.css';

const telegram = window.Telegram?.WebApp;
const inTelegram = Boolean(telegram?.initData);
const navigation = [
  ['spin', 'Прокрутка', Crosshair], ['market', 'Маркет', Gavel], ['garage', 'Гараж', CarFront],
  ['tasks', 'Задания', Target], ['shop', 'Магазин', ShoppingBag],
];
const plateExamples = {
  RU: { serial: 'А 333 АА', region: '78' },
  KZ: { serial: '341 AAA', region: '01' },
  AE: { serial: '44474', region: '1' },
};
const smallNumber = new Intl.NumberFormat('ru-RU');
const section = new URLSearchParams(location.search);
const startProfile = telegram?.initDataUnsafe?.start_param?.match(/^p_(\d+)$/)?.[1] || section.get('profile');

function localId() {
  let id = localStorage.getItem('nomeroblat-player') ?? localStorage.getItem('gosnomer-player');
  if (!id) {
    id = crypto.randomUUID();
  }
  localStorage.setItem('nomeroblat-player', id);
  return id;
}
async function request(path, data) {
  const headers = inTelegram ? { 'X-Telegram-Init': telegram.initData } : { 'X-Preview-ID': localId() };
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/' + path, { headers, ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return { ...result, receivedAt: Date.now() };
}
function fullscreen() {
  if (inTelegram) {
    telegram.expand();
    if (telegram.isVersionAtLeast('8.0') && !telegram.isFullscreen) telegram.requestFullscreen();
  } else {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
}
function Rarity({ tier }) {
  const rarity = rarities[tier];
  return <span className="rarity" style={{ '--rarity': rarity.color }}><i />{rarity.title}</span>;
}
function Brand() {
  return <span className="brand"><span className="brand-icon" aria-hidden="true">NB</span>NomeroBlat</span>;
}
function Stats({ stats }) {
  return <div className="stats">
    {[[Sparkles, 'Удача', stats.luck], [Zap, 'Скорость', stats.speed], [Tag, 'Наценка', stats.sale]].map(([Icon, name, value]) =>
      <div key={name}><Icon size={17} /><span>{name}</span><b>+{value}%</b></div>)}
  </div>;
}
function Title({ icon: Icon, children, extra }) {
  return <div className="section-title"><h2><Icon size={19} />{children}</h2>{extra}</div>;
}

function App() {
  const [page, setPage] = useState(startProfile ? 'profile' : 'spin');
  const stateRequest = useRef(0);
  const [state, setState] = useState(null);
  const [country, setCountry] = useState('RU');
  const [reelSpin, setReelSpin] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [landed, setLanded] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState('');
  const [publicProfile, setPublicProfile] = useState(null);
  const [filter, setFilter] = useState('stock');
  const [pending, setPending] = useState(false);
  const [wallClock, setWallClock] = useState(Date.now);
  const [quantities, setQuantities] = useState({});
  const busy = useRef(false);
  const noticeTimer = useRef(null);
  const mainRef = useRef(null);
  useMaterialMotion(page, mainRef);
  const activeDialog = useRef(null);
  const { me, inventory = [], lots = [], tasks = [], market } = state ?? {};
  const serverNow = state ? Math.max(Date.now(), wallClock) + state.serverTime - state.receivedAt : wallClock;
  const stats = me ? bonuses({ ...me, garage: me.showcased.map(plate => plate.id) }, inventory, me.boostEnds, serverNow)
    : { luck: 0, speed: 0, sale: 0 };

  function show(text) {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 3500);
  }
  async function refresh() {
    const revision = ++stateRequest.current;
    try {
      const updated = await request('state');
      if (revision !== stateRequest.current) return;
      setState(updated);
      setLoadError('');
    } catch (error) {
      if (revision === stateRequest.current) setLoadError(error.message);
    }
  }
  const go = next => {
    setPage(next);
    if (next === 'profile') setPublicProfile(null);
    window.scrollTo(0, 0);
    mainRef.current?.scrollTo(0, 0);
  };
  async function viewProfile(id) {
    try {
      const profile = await request('profile/' + encodeURIComponent(id));
      go('profile');
      setPublicProfile(profile);
    } catch (error) {
      show(error.message);
    }
  }
  useEffect(() => {
    if (inTelegram) {
      telegram.setHeaderColor('#161311');
      telegram.setBackgroundColor('#161311');
      telegram.ready();
      fullscreen();
    }
    refresh();
    if (startProfile) viewProfile(startProfile);
  }, []);
  useEffect(() => {
    if (page !== 'market' && page !== 'shop') return;
    if (!busy.current) refresh();
    const timer = setInterval(() => { if (!busy.current) refresh(); }, 6000);
    return () => clearInterval(timer);
  }, [page]);
  const needsClock = page === 'market' || Object.values(me?.boostEnds ?? {}).some(end => end > serverNow);
  useEffect(() => {
    if (!needsClock) return;
    const timer = setInterval(() => setWallClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [needsClock]);
  useEffect(() => {
    const el = activeDialog.current;
    if (dialog && el && !el.open) el.showModal();
    if (!dialog && el?.open) el.close();
  }, [dialog]);

  async function action(name, data, success, after) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    try {
      const updated = await request('action/' + name, data);
      if (after) await after(updated);
      stateRequest.current++;
      setState(old => ({ ...updated, preview: old?.preview, botUsername: old?.botUsername }));
      if (success) show(success);
      return true;
    } catch (error) {
      show(error.message);
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function spin() {
    if (busy.current || !me) return;
    setLanded(null);
    setRolling(true);
    await action('spin', { country }, '', async updated => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const duration = Math.round(1600 / (1 + stats.speed / 100));
        setReelSpin({ from: plate, to: updated.result, duration, startedAt: performance.now() });
        await new Promise(resolve => setTimeout(resolve, duration + 35));
      }
      setLanded(updated.result.id);
      if (inTelegram) telegram.HapticFeedback?.notificationOccurred('success');
      show('Номер добавлен в инвентарь');
    });
    setReelSpin(null);
    setRolling(false);
  }
  async function invoice(key, quantity = 1, accepted = false) {
    if (busy.current) return;
    if (!inTelegram || !telegram.openInvoice) {
      show('Покупки Stars доступны в Telegram');
      return;
    }
    if (!me.acceptedTerms && !accepted) {
      show('');
      setDialog({ type: 'payment-terms', key, quantity });
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      const { link } = await request('action/invoice', { key, quantity, ...(accepted ? { termsVersion } : {}) });
      const result = await new Promise(resolve => telegram.openInvoice(link, resolve));
      if (result === 'paid' || result === 'pending') {
        show(result === 'paid' ? 'Платёж принят. Обновляем баланс' : 'Платёж обрабатывается');
        for (const delay of [0, 800, 1700]) {
          await new Promise(resolve => setTimeout(resolve, delay));
          await refresh();
        }
      } else if (result === 'failed') show('Платёж не прошёл');
    } catch (error) {
      show(error.message);
    } finally {
      setPending(false);
      busy.current = false;
    }
  }

  function channel(task) {
    if (!task.username) return;
    const link = 'https://t.me/' + task.username;
    if (inTelegram) telegram.openTelegramLink(link);
    else window.open(link, '_blank', 'noopener,noreferrer');
  }

  const last = me?.recent.find(p => p.country === country);
  const example = plateExamples[country] ?? {
    serial: countries[country].format.replaceAll('L', 'A').replaceAll('D', '7'),
    region: countries[country].region[0] ?? '',
  };
  const plate = reelSpin?.to ?? last ?? { country, ...example };
  const openTasks = tasks.filter(task => !task.claimed);
  const displayedLots = filter === 'stock' ? [] : filter === 'all' ? lots : lots.filter(lot => filter === 'own' ? lot.seller === me.id : lot.kind === filter);
  const profile = publicProfile ?? me;

  return <div className="app-shell">
    <nav className="dock" aria-label="Основная навигация">{navigation.map(([key, title, Icon]) =>
      <button key={key} className={page === key ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
        <span className="nav-indicator"><Icon size={23} /></span><span>{title}</span>{key === 'tasks' && openTasks.length > 0 && <small>{openTasks.length}</small>}
      </button>)}</nav>
    <div className="workspace">
      <header className="topbar">
        <button className="brand-button" onClick={() => go('spin')}><Brand /></button>
        <div className="top-actions">
          <button className="balance" onClick={() => go('shop')} aria-label="Баланс. Открыть магазин"><Wallet size={16} /><b>{me ? money(me.balance) : '—'}</b><span><Plus size={14} /></span></button>
          <button className="icon-btn fullscreen" onClick={fullscreen} title="На весь экран" aria-label="На весь экран"><Maximize size={17} /></button>
          <button className={'icon-btn profile-button ' + (page === 'profile' ? 'selected' : '')} onClick={() => go('profile')} aria-label="Профиль"><UserRound size={17} /></button>
        </div>
      </header>
      <main ref={mainRef}>
        {!state ? <div className="empty panel">{loadError || 'Загружаем гараж…'}{loadError && <button className="secondary" onClick={refresh}>Повторить</button>}</div> :
          page === 'spin' ? <>
            <section className="promo promo-spin" aria-label="Коллекция автономеров">
              <h1>Прокрутка</h1>
              <p>Поймай свой редкий номер.</p>
            </section>
            <div className="spin-layout">
              <div className="spin-main">
                <section className="machine" data-rolling={rolling || undefined} aria-label="Прокрутка автомобильного номера">
                  <div className="machine-settings">
                    <label className="country"><Globe2 size={17} /><select value={country} onChange={e => setCountry(e.target.value)} disabled={rolling} aria-label="Страна номера">
                      {Object.entries(countries).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}</select><ChevronDown size={15} /></label>
                    <button className="icon-btn odds" aria-label="Шансы выпадения" title="Шансы выпадения" onClick={() => setDialog({ type: 'odds' })}><CircleHelp size={20} /></button>
                  </div>
                  <div className={'machine-center' + (!rolling && last && landed === last.id ? ' result-landed' : '')} style={{ '--result-color': last ? rarities[last.tier].color : '' }}>
                    <Plate plate={plate} animation={reelSpin} large />
                  </div>
                  <div className="machine-status" aria-live="polite">
                    {rolling ? 'Прокручиваем…' : last ? <><Rarity tier={plate.tier} /><strong>{money(plate.value)}</strong></> : 'Пример номера'}
                  </div>
                </section>
                <div className="machine-controls">
                  <button className="primary spin-button" onClick={spin} disabled={pending || rolling}>
                    <RotateCw size={18} className={rolling ? 'rotating' : ''} />
                    <ShinyText text={rolling ? 'Крутим…' : 'Крутить'} color="#512109" shineColor="#845028" trigger="hover" speed={.5} />
                    <span className="spin-price">{money(spinPrice)}</span>
                  </button>
                  {last && inventory.some(item => item.id === last.id) && !lots.some(lot => lot.plate.id === last.id) &&
                    <button className="secondary quick-sale" disabled={pending || rolling} onClick={() => setDialog({ type: 'scrap', item: last })}>Продать за {money(buybackPrice(last, stats.sale))}</button>}
                </div>
                <section className="history">
                  <Title icon={History} extra={<button className="text-button" onClick={() => go('garage')}>Инвентарь <ArrowUpRight size={15} /></button>}>Последние прокрутки</Title>
                  {me.recent.length ? <div className="history-list">{me.recent.slice(0, 4).map(item => <article key={item.id}><button className="history-plate" aria-label={'Открыть номер ' + item.serial} onClick={() => setDialog({ type: 'plate-details', item })}><Plate plate={item} /></button></article>)}</div> :
                    <div className="history-empty">Здесь появятся номера после первой прокрутки.</div>}
                </section>
              </div>
              <div className="spin-side">
                <div className="bonus-band">
                  <div><h2>Бонусы</h2><button className="text-button" onClick={() => go('shop')}>Улучшить <ArrowUpRight size={15} /></button></div>
                  <Stats stats={stats} />
                </div>
                <section className="tasks-widget">
                  <Title icon={Target} extra={<button className="text-button" onClick={() => go('tasks')}>Все задания <ArrowUpRight size={15} /></button>}>Задания</Title>
                  {openTasks.length ? <div className="widget-tasks">{openTasks.map(task => <button key={task.id} className="task-short" onClick={() => go('tasks')}><Flag size={16} /><span>{task.name}</span><strong>+{money(task.reward)}</strong></button>)}</div> :
                    <div className="history-empty">{tasks.length ? 'Все доступные задания выполнены.' : 'Новые задания появятся здесь.'}</div>}
                </section>
              </div>
            </div>
          </> : page === 'market' ? <>
            <div className="promo promo-market"><div><h1>Маркет</h1><p>Продажи и аукционы номеров.</p></div><button className="primary" onClick={() => go('garage')}><Plus size={19} /> Выставить номер</button></div>
            <div className="filters">{[['stock','Поставка'],['all','Все лоты'],['sale','Продажа'],['auction','Аукцион'],['own','Мои лоты']].map(([key, label]) => <button key={key} aria-pressed={filter === key} className={filter === key ? 'on' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div>
            {(filter === 'stock' || filter === 'all') && market && <section className="shop-section">
              <Title icon={Package} extra={<small>{market.nextRestock > serverNow ? 'До поставки ' + timerLabel(market.nextRestock - serverNow) : 'Обновляем остатки…'}</small>}>Почасовая поставка</Title>
              <div className="cards">{market.offers.map(offer => <article className="panel item-card" key={offer.key}>
                <div className="item-head"><Rarity tier={offer.plate.tier} /></div><Plate plate={offer.plate} />
                <div className="item-meta"><span>Осталось {offer.left} из {offer.stock}</span><small>Лимит {offer.limit} на игрока</small></div>
                <div className="item-foot"><strong>{money(offer.price)}</strong>
                  <button className="primary" disabled={pending || !offer.left || market.nextRestock <= serverNow || offer.bought >= offer.limit}
                    onClick={() => setDialog({ type: 'stock-buy', offer, cycle: market.cycle, requestId: crypto.randomUUID() })}>
                    {offer.bought >= offer.limit ? 'Лимит исчерпан' : offer.left ? 'Купить' : 'Распродано'}</button></div>
              </article>)}</div>
            </section>}
            {filter !== 'stock' && (displayedLots.length ? <div className="cards">{displayedLots.map(lot => <article className="panel item-card" key={lot.id}>
              <div className="item-head"><Rarity tier={lot.plate.tier} /><span className="tag">{lot.kind === 'auction' ? <Gavel size={14} /> : <Tag size={14} />}{lot.kind === 'auction' ? 'Аукцион' : 'Продажа'}</span></div>
              <Plate plate={lot.plate} />
              <div className="item-meta"><button className="text-button" onClick={() => viewProfile(lot.seller)}><UserRound size={14} /> {lot.sellerName}</button>{lot.ends > 0 && <small><Clock3 size={13} /> {Math.max(0, Math.ceil((lot.ends - Date.now()) / 60000))} мин</small>}</div>
              <div className="item-foot"><strong>{money(lot.price)}</strong>
                {lot.seller === me.id ? <button className="secondary" disabled={pending || !!lot.bidder} onClick={() => action('cancel', { id: lot.id }, 'Лот снят')}>Снять</button> :
                  <button className="primary" disabled={pending || lot.bidder === me.id} onClick={() => setDialog({ type: lot.kind === 'auction' ? 'bid' : 'buy', lot })}>{lot.bidder === me.id ? 'Твоя ставка' : lot.kind === 'auction' ? 'Поставить' : 'Купить'}</button>}</div>
            </article>)}</div> : <div className="empty panel"><Gavel /> В этой категории пока нет лотов</div>)}
          </> : page === 'garage' ? <>
            <div className="page-heading"><div><h1>Гараж</h1><p>Закрепи до трёх номеров в профиле. Редкость даёт бонус к удаче и скорости.</p></div><button className="secondary" onClick={() => go('profile')}><UserRound size={17} /> Мой профиль</button></div>
            <section className="panel showroom"><Title icon={CarFront} extra={<span className="tag">{me.showcased.length} / 3</span>}>Витрина</Title>
              <div className="showcase-slots">{Array.from({ length: 3 }, (_, i) => <div key={i} style={{ '--frame': frames.find(f => f.key === me.frame)?.color }}>
                {me.showcased[i] ? <><Plate plate={me.showcased[i]} /><small>+{garageBonus(me.showcased[i])}% к удаче и скорости</small></> : <><Plus size={23} /><small>Свободное место</small></>}
              </div>)}</div></section>
            <div className="inventory-title"><Title icon={Package} extra={<span className="tag">{inventory.length}</span>}>Инвентарь</Title></div>
            {inventory.length ? <div className="cards">{inventory.map(item => {
              const listed = lots.some(lot => lot.plate.id === item.id);
              const pinned = me.showcased.some(p => p.id === item.id);
              return <article className="item-card panel" key={item.id}>
                <div className="item-head"><Rarity tier={item.tier} /><span className="tag">{listed ? 'На маркете' : countries[item.country].code}</span></div><Plate plate={item} />
                <div className="inventory-actions"><button className="secondary" disabled={listed || pending} onClick={() => action('garage', { id: item.id }, pinned ? 'Номер убран с витрины' : 'Номер на витрине')}>{pinned ? 'Снять с витрины' : 'На витрину'}</button>
                  <button className="secondary" disabled={listed || pending} onClick={() => setDialog({ type: 'list', item })}>На маркет</button>
                  <button className="text-button" disabled={listed || pending} onClick={() => setDialog({ type: 'scrap', item })}>Выкуп за {money(buybackPrice(item, stats.sale))}</button></div>
              </article>;
            })}</div> : <div className="empty panel"><Package /> Инвентарь пуст <button className="primary" onClick={() => go('spin')}>Крутить номер <ArrowRight size={17} /></button></div>}
          </> : page === 'tasks' ? <>
            <div className="page-heading"><div><h1>Задания</h1><p>Подписывайся на каналы и получай игровые рубли.</p></div></div>
            {tasks.length ? <div className="rows">{[...openTasks, ...tasks.filter(t => t.claimed)].map(task => <article className="panel task-row" key={task.id}>
              <span className="task-icon"><Flag size={21} /></span><div><b>{task.name}</b><small>{task.username ? '@' + task.username : 'Пробное задание'}</small></div>
              <strong>+{money(task.reward)}</strong>{task.claimed ? <span className="paid"><Check size={18} /> Получено</span> : <div className="row-actions">
                {task.username && <button className="secondary" onClick={() => channel(task)}>Подписаться <ArrowUpRight size={15} /></button>}
                <button className="primary" disabled={pending} onClick={() => action('claim', { id: task.id }, 'Награда начислена')}>Получить</button>
              </div>}
            </article>)}</div> : <div className="empty panel"><Target /> Пока нет заданий</div>}
          </> : page === 'shop' ? <>
            <div className="page-heading"><div><h1>Магазин</h1><p>Игровые рубли, временные бусты и рамки для гаража.</p></div></div>
            <div className="shop-section"><Title icon={Coins}>Игровые рубли</Title><div className="cards">{packs.map(pack => <article className="panel shop-card" key={pack.key}><div className="shop-icon generated-icon"><img src={'/art/' + pack.key + '.webp'} alt="" width="58" height="58" /></div><h3>{money(pack.amount)}</h3><button className="primary" disabled={pending} onClick={() => invoice(pack.key)}><Star size={16} /> {pack.stars} Stars</button></article>)}</div></div>
            <div className="shop-section"><Title icon={Zap}>Бусты</Title><div className="cards">{boosters.map(item => {
              const quantity = quantities[item.key] ?? 1;
              const remaining = (me.boostEnds?.[item.key] ?? 0) - serverNow;
              return <article className="panel shop-card" key={item.key}><div className="shop-icon generated-icon"><img src={'/art/' + item.key + '.webp'} alt="" width="58" height="58" /></div><div className="boost-copy"><h3>{item.title}</h3><p>{item.description}</p><small>{remaining > 0 ? 'Активен ещё ' + timerLabel(remaining) : 'Действует 15 мин за штуку'}</small></div>
                <div className="row-actions">
                  <select className="boost-quantity" aria-label={'Количество: ' + item.title} value={quantity}
                    onChange={event => setQuantities(old => ({ ...old, [item.key]: Number(event.target.value) }))}>
                    {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{15 * (i + 1)} мин</option>)}
                  </select>
                  <button className="primary" disabled={pending} onClick={() => action('boost', { key: item.key, quantity }, 'Добавлено ' + 15 * quantity + ' мин')}>{money(item.price * quantity)}</button>
                  <button className="secondary" disabled={pending} onClick={() => invoice(item.key, quantity)}><Star size={15} /> {item.stars * quantity}</button>
                </div></article>;
            })}</div></div>
            <div className="shop-section"><Title icon={Shield}>Рамки</Title><div className="cards frame-cards">{frames.map(frame => <article className="panel shop-card" key={frame.key}><div className="shop-icon" style={{ color: frame.color }}><Shield /></div><h3>{frame.title}</h3>
              <button className="secondary" disabled={pending || me.frame === frame.key} onClick={() => frame.stars && !me.frames.includes(frame.key) ? invoice(frame.key) : action('frame', { key: frame.key }, 'Рамка установлена')}>{me.frame === frame.key ? 'Установлена' : me.frames.includes(frame.key) ? 'Установить' : frame.stars ? <><Star size={15} /> {frame.stars}</> : money(frame.price)}</button></article>)}</div></div>
          </> : <>
            <div className="page-heading"><div><h1>Профиль</h1><p>Коллекция и лучшие номера игрока.</p></div>{publicProfile ? <button className="secondary" onClick={() => go('market')}><ArrowLeft size={17} /> Маркет</button> : <button className="secondary" onClick={async () => {
              const link = state.botUsername ? 'https://t.me/' + state.botUsername + '?startapp=p_' + me.id : location.origin + '/?profile=' + encodeURIComponent(me.id);
              try { await navigator.clipboard.writeText(link); show('Ссылка скопирована'); } catch { setDialog({ type: 'share', link }); }
            }}>Поделиться <ArrowUpRight size={17} /></button>}</div>
            <section className="panel profile-card">
              <div className="profile-identity"><div className="avatar" style={{ borderColor: frames.find(f => f.key === profile.frame)?.color }}><UserRound size={30} /></div>
                <div><h2>{profile.name}</h2><p>{profile.collections} в коллекции · {profile.spins} прокруток</p></div></div>
              <Stats stats={profile.bonuses} />
            </section>
            <section className="panel showroom profile-showroom"><Title icon={CarFront}>Лучшие номера</Title>
              {profile.showcased.length ? <div className="showcase-slots">{profile.showcased.map(item => <div key={item.id} style={{ '--frame': frames.find(f => f.key === profile.frame)?.color }}><Plate plate={item} /><Rarity tier={item.tier} /></div>)}</div> :
                <div className="history-empty"><CarFront size={19} /> Витрина пока пуста</div>}</section>
          </>}
      </main>
    </div>
    <dialog ref={activeDialog} aria-labelledby="dialog-title" onClose={() => setDialog(null)}><div className="dialog-inner">
      <button className="icon-btn dialog-close" onClick={() => setDialog(null)} aria-label="Закрыть"><X size={20} /></button>
      {dialog && <GameDialog key={dialog.type + (dialog.item?.id ?? dialog.lot?.id ?? '')} dialog={dialog} stats={stats} pending={pending} action={action} invoice={invoice} close={() => setDialog(null)} />}
      {dialog && notice && <div className="dialog-notice" role="status">{notice}</div>}
    </div></dialog>
    {!dialog && <div className={'toast ' + (notice ? 'visible' : '')} role="status">{notice}</div>}
  </div>;
}

function timerLabel(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function GameDialog({ dialog, pending, stats, action, invoice, close }) {
  const { type, item, lot } = dialog;
  const [price, setPrice] = useState(type === 'bid' ? lot.price + (lot.bidder ? 100 : 0) : item?.value ?? '');
  const [kind, setKind] = useState('sale');
  const [hours, setHours] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const titles = { list: 'Выставить номер', bid: 'Сделать ставку', buy: 'Купить номер', scrap: 'Выкуп номера' };
  const submit = async e => {
    e.preventDefault();
    const data = type === 'list' ? { id: item.id, price: Number(price), kind, hours } : type === 'scrap' ? { id: item.id } : { id: lot.id, price: type === 'buy' ? lot.price : Number(price) };
    if (await action(type, data, { list: 'Лот опубликован', bid: 'Ставка принята', buy: 'Номер в инвентаре', scrap: 'Номер выкуплен' }[type])) close();
  };
  if (type === 'plate-details') return <><h2 id="dialog-title">Номер</h2><Plate plate={item} large />
    <div className="plate-details"><Rarity tier={item.tier} /><strong>{money(item.value)}</strong></div>
    <p>{countries[item.country].name}</p></>;
  if (type === 'payment-terms') return <><h2 id="dialog-title">Покупка за Stars</h2>
    <p><a href="/terms" target="_blank" rel="noopener noreferrer">Открыть условия покупок</a></p>
    <label className="terms-choice"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />Я принимаю условия покупок</label>
    <button className="primary" disabled={!accepted || pending} onClick={() => {
      close();
      invoice(dialog.key, dialog.quantity, true);
    }}>К оплате</button></>;
  if (type === 'stock-buy') return <form onSubmit={async e => {
    e.preventDefault();
    const { offer, cycle, requestId } = dialog;
    if (await action(type, { key: offer.key, price: offer.price, cycle, requestId }, 'Номер в инвентаре')) close();
  }}><h2 id="dialog-title">Купить номер</h2><Plate plate={dialog.offer.plate} />
    <p>Цена — {money(dialog.offer.price)}.</p>
    <button className="primary" disabled={pending}>Купить</button></form>;
  if (type === 'odds') {
    const weights = rarityWeights(stats.luck);
    return <><h2 id="dialog-title">Шансы выпадения</h2><p>С учётом твоих бонусов к удаче.</p><div className="odds-table">{rarities.map((rarity, index) => <div key={rarity.title}><Rarity tier={index} /><strong>{smallNumber.format(weights[index] / 100)}%</strong></div>)}</div></>;
  }
  if (type === 'share') return <><h2 id="dialog-title">Ссылка на профиль</h2><input aria-label="Ссылка на профиль" readOnly value={dialog.link} onFocus={e => e.target.select()} /></>;
  return <form onSubmit={submit}><h2 id="dialog-title">{titles[type]}</h2><Plate plate={item ?? lot.plate} />
    {type === 'list' && <label>Тип лота<select value={kind} onChange={e => setKind(e.target.value)}><option value="sale">Продажа</option><option value="auction">Аукцион</option></select></label>}
    {(type === 'bid' || type === 'list') && <label>{type === 'list' && kind === 'auction' ? 'Стартовая цена, ₽' : 'Сумма, ₽'}<input type="number" required min={type === 'bid' ? lot.price + (lot.bidder ? 100 : 0) : 100} max="100000000" value={price} onChange={e => setPrice(e.target.value)} /></label>}
    {type === 'list' && kind === 'auction' && <label>Срок<select value={hours} onChange={e => setHours(Number(e.target.value))}><option value="1">1 час</option><option value="6">6 часов</option><option value="24">24 часа</option></select></label>}
    {type === 'scrap' && <p>Игра выкупит номер за {money(buybackPrice(item, stats.sale))}.</p>}
    {type === 'buy' && <p>Цена — {money(lot.price)}.</p>}
    <button className="primary" disabled={pending} type="submit">{titles[type]} <ArrowRight size={17} /></button>
  </form>;
}

createRoot(document.getElementById('root')).render(<App />);
