import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CarFront, Check, ChevronDown, CircleHelp, Crosshair, Flag, Gavel, Globe2, History, Maximize, Package, Plus, RotateCw, ShoppingBag, Sparkles, Star, Tag, Target, UserRound, Wallet, X, Zap } from 'lucide-react';
import '@fontsource-variable/roboto-flex';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/noto-sans-arabic/arabic-800.css';
import '@fontsource/oswald/700.css';
import ShinyText from './ShinyText.jsx';
import Plate from './Plate.jsx';
import { useMaterialMotion } from './materialMotion.js';
import { bonuses, buybackPrice, countries, frames, garageBonus, money, rarities, rarityWeights, spinPrice, termsVersion } from './catalog.js';
import Shop from './shop/Shop';
import TopNotice from './shop/TopNotice';
import Market from './market/Market';
import MarketPlate from './market/MarketPlate';
import { TmaScope } from './garage/tma/Scope';
import DropdownMenu from './garage/tma/components/DropdownMenu';
import TextField from './garage/tma/components/TextField';
import Text from './garage/tma/components/Text';
import HeaderButton from './garage/tma/components/PanelHeader/HeaderButton';
import { RegularButton } from './garage/tma/components/Button/RegularButton';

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
const initialPage = navigation.find(([key]) => key === section.get('section'))?.[0] ?? 'spin';
const startProfile = telegram?.initDataUnsafe?.start_param?.match(/^p_(\d+)$/)?.[1] || section.get('profile');

function localId() {
  let id = localStorage.getItem('nomeroblat-player') ?? localStorage.getItem('gosnomer-player');
  if (!id) {
    id = crypto.randomUUID();
  }
  localStorage.setItem('nomeroblat-player', id);
  return id;
}
export async function request(path, data) {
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

export default function App({ shopOnly = false, marketOnly = false, active = true }) {
  const [page, setPage] = useState(shopOnly ? 'shop' : marketOnly ? 'market' : startProfile ? 'profile' : initialPage);
  const stateRequest = useRef(0);
  const [state, setState] = useState(null);
  const [country, setCountry] = useState('RU');
  const [reelSpin, setReelSpin] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [landed, setLanded] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [marketDialogClosing, setMarketDialogClosing] = useState(false);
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
  const { me, inventory = [], lots = [], tasks = [], market, preview } = state ?? {};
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
    if (inTelegram && !shopOnly && !marketOnly) {
      telegram.setHeaderColor('#161311');
      telegram.setBackgroundColor('#161311');
      telegram.ready();
      fullscreen();
    }
    refresh();
    if (startProfile && !shopOnly && !marketOnly) viewProfile(startProfile);
    return () => clearTimeout(noticeTimer.current);
  }, []);
  useEffect(() => {
    if (!active || (page !== 'market' && page !== 'shop')) return;
    if (!busy.current) refresh();
    const timer = setInterval(() => { if (!busy.current) refresh(); }, 6000);
    return () => clearInterval(timer);
  }, [page, active]);
  const needsClock = active && (page === 'market' || Object.values(me?.boostEnds ?? {}).some(end => end > serverNow));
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

  const shop = state ? (
    <Shop
      me={me}
      pending={pending}
      quantities={quantities}
      setQuantities={setQuantities}
      action={action}
      invoice={invoice}
      serverNow={serverNow}
      timerLabel={timerLabel}
      notice={dialog ? "" : notice}
      compact={shopOnly}
    />
  ) : (
    <div className="empty panel">
      {loadError || 'Загружаем магазин…'}
      {loadError && <button className="secondary" onClick={refresh}>Повторить</button>}
    </div>
  );

  const marketView = marketOnly || page === 'market';
  function dismissDialog() {
    if (marketView && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      setMarketDialogClosing(true);
    } else {
      setDialog(null);
    }
  }

  const dialogContent = dialog && <GameDialog key={dialog.type + (dialog.item?.id ?? dialog.lot?.id ?? '')}
    dialog={dialog} stats={stats} pending={pending} action={action} invoice={invoice}
    close={dismissDialog} marketKit={marketView} />;
  const dialogNotice = dialog && notice && (marketView || shopOnly || page === 'shop'
    ? <TopNotice message={notice} />
    : <div className="dialog-notice" role="status">{notice}</div>);
  const overlays = <>
    <dialog ref={activeDialog} aria-labelledby="dialog-title" data-closing={marketDialogClosing || undefined}
      onClose={() => {
        setDialog(null);
        setMarketDialogClosing(false);
      }}
      onCancel={event => {
        if (!marketView || event.target !== event.currentTarget) return;
        event.preventDefault();
        dismissDialog();
      }}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === 'market-dialog-exit') {
          setDialog(null);
        }
      }}
    >
      {marketView ? <>
        <TmaScope skin="apple" scheme="dark" className="market-dialog-kit">
          <div className="market-dialog-close">
            <HeaderButton variant="regular" onClick={dismissDialog} aria-label="Закрыть"><X size={20} /></HeaderButton>
          </div>
          {dialogContent}
        </TmaScope>
        {dialogNotice}
      </> : <div className="dialog-inner">
        <button className="icon-btn dialog-close" onClick={() => setDialog(null)} aria-label="Закрыть"><X size={20} /></button>
        {dialogContent}
        {dialogNotice}
      </div>}
    </dialog>
    {!dialog && (marketView ? <TopNotice message={notice} /> : page !== 'shop' && <div className={'toast ' + (notice ? 'visible' : '')} role="status">{notice}</div>)}
  </>;

  if (shopOnly) return <div className="garage-shop-body">{shop}{overlays}</div>;

  if (marketView) return <div className="market-app" data-profile-skin={page === 'profile' ? profile?.skin ?? 'zhiguli' : undefined}>
    <Market mainRef={mainRef} me={me} market={market} lots={{ filter, setFilter, items: displayedLots }}
      pending={pending} serverNow={serverNow} loadError={loadError} refresh={refresh} setDialog={setDialog}
      embedded={marketOnly} view={page} profile={profile} preview={preview}
      listedPlates={lots.filter(lot => lot.seller === profile?.id).map(lot => lot.plate)} inventory={inventory.filter(item => !lots.some(lot => lot.plate.id === item.id))}
      onBack={() => go('market')} onList={() => go('garage')} onProfile={viewProfile} />
    {overlays}
  </div>;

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
          </> : page === 'shop' ? (
            shop
          ) : <>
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
    {overlays}
  </div>;
}

function timerLabel(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

const marketDurations = { 1: '1 час', 6: '6 часов', 24: '24 часа' };

function MarketChoice({ label, value, options, onChange }) {
  return (
    <div className="market-form-field">
      <Text variant="footnote">{label}</Text>
      <DropdownMenu compact items={options} defaultItem={value} onChange={onChange}
        trigger={ariaProps => (
          <RegularButton variant="tinted" glassRim isFill whileTap={undefined}
            label={<span className="market-choice-label">{value}<ChevronDown size={16} aria-hidden="true" /></span>}
            aria-label={`${label}: ${value}`} {...ariaProps} />
        )} />
    </div>
  );
}

function GameDialog({ dialog, pending, stats, action, invoice, close, marketKit }) {
  const { type, item, lot } = dialog;
  const [price, setPrice] = useState(type === 'bid' ? lot.price + (lot.bidder ? 100 : 0) : item?.value ?? '');
  const [kind, setKind] = useState('sale');
  const [hours, setHours] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const minimumPrice = type === 'bid' ? lot.price + (lot.bidder ? 100 : 0) : 100;
  const priceLabel = type === 'list' && kind === 'auction' ? 'Стартовая цена, ₽' : 'Сумма, ₽';
  const titles = { list: 'Выставить номер', bid: 'Сделать ставку', buy: 'Купить номер', scrap: 'Выкуп номера' };
  const submit = async e => {
    e.preventDefault();
    if (marketKit && (type === 'bid' || type === 'list')) {
      const field = e.currentTarget.elements.namedItem('marketPrice');
      const amount = Number(price);
      if (amount < minimumPrice || amount > 100000000) {
        field.setCustomValidity(`Введите сумму от ${money(minimumPrice)} до ${money(100000000)}.`);
        field.reportValidity();
        return;
      }
    }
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
  const submitButton = label => marketKit
    ? <RegularButton variant="filled" isFill type="submit" disabled={pending} onClick={() => {}} label={label} />
    : <button className="primary" disabled={pending} type="submit">{label}</button>;
  if (type === 'cancel-lot') return <form onSubmit={async event => {
    event.preventDefault();
    if (await action('cancel', { id: lot.id }, 'Лот снят')) close();
  }}>
    <h2 id="dialog-title">Снять лот?</h2>
    <MarketPlate plate={lot.plate} />
    {submitButton('Снять лот')}
  </form>;
  if (type === 'stock-buy') return <form onSubmit={async e => {
    e.preventDefault();
    const { offer, cycle, requestId } = dialog;
    if (await action(type, { key: offer.key, price: offer.price, cycle, requestId }, 'Номер в инвентаре')) close();
  }}><h2 id="dialog-title">Купить номер</h2>{marketKit ? <MarketPlate plate={dialog.offer.plate} animate /> : <Plate plate={dialog.offer.plate} />}
    {marketKit
      ? <p className="market-stock-limit">Лимит на игрока: {dialog.offer.limit}</p>
      : <p>Цена — {money(dialog.offer.price)}.</p>}
    {submitButton(marketKit ? `Купить за ${money(dialog.offer.price)}` : 'Купить')}</form>;
  if (type === 'odds') {
    const weights = rarityWeights(stats.luck);
    return <><h2 id="dialog-title">Шансы выпадения</h2><p>С учётом твоих бонусов к удаче.</p><div className="odds-table">{rarities.map((rarity, index) => <div key={rarity.title}><Rarity tier={index} /><strong>{smallNumber.format(weights[index] / 100)}%</strong></div>)}</div></>;
  }
  if (type === 'share') return <><h2 id="dialog-title">Ссылка на профиль</h2><input aria-label="Ссылка на профиль" readOnly value={dialog.link} onFocus={e => e.target.select()} /></>;
  return <form onSubmit={submit}><h2 id="dialog-title">{titles[type]}</h2>{marketKit ? <MarketPlate plate={item ?? lot.plate} animate /> : <Plate plate={item ?? lot.plate} />}
    {marketKit ? <>
      {type === 'list' && <MarketChoice label="Тип лота" value={kind === 'sale' ? 'Продажа' : 'Аукцион'}
        options={['Продажа', 'Аукцион']} onChange={value => setKind(value === 'Продажа' ? 'sale' : 'auction')} />}
      {(type === 'bid' || type === 'list') && <div className="market-form-field">
        <Text variant="footnote">{priceLabel}</Text>
        <TextField name="marketPrice" label={priceLabel} placeholder="" inputMode="numeric"
          value={String(price)} required pattern="[0-9]+" maxLength={9}
          onInput={event => event.currentTarget.setCustomValidity('')}
          onChange={value => setPrice(value.replace(/[^0-9]/g, ''))} />
      </div>}
      {type === 'list' && kind === 'auction' && <MarketChoice label="Срок" value={marketDurations[hours]}
        options={Object.values(marketDurations)} onChange={value => setHours(Number.parseInt(value, 10))} />}
    </> : <>
    {type === 'list' && <label>Тип лота<select value={kind} onChange={e => setKind(e.target.value)}><option value="sale">Продажа</option><option value="auction">Аукцион</option></select></label>}
    {(type === 'bid' || type === 'list') && <label>{type === 'list' && kind === 'auction' ? 'Стартовая цена, ₽' : 'Сумма, ₽'}<input type="number" required min={type === 'bid' ? lot.price + (lot.bidder ? 100 : 0) : 100} max="100000000" value={price} onChange={e => setPrice(e.target.value)} /></label>}
    {type === 'list' && kind === 'auction' && <label>Срок<select value={hours} onChange={e => setHours(Number(e.target.value))}><option value="1">1 час</option><option value="6">6 часов</option><option value="24">24 часа</option></select></label>}
    </>}
    {type === 'scrap' && <p>Игра выкупит номер за {money(buybackPrice(item, stats.sale))}.</p>}
    {type === 'buy' && !marketKit && <p>Цена — {money(lot.price)}.</p>}
    {submitButton(marketKit
      ? type === 'buy' ? `Купить за ${money(lot.price)}` : titles[type]
      : <>{titles[type]} <ArrowRight size={17} /></>)}
  </form>;
}
