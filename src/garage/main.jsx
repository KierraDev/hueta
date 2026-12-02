import '../no-copy';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { TmaScope } from './tma/Scope';
import { RegularButton } from './tma/components/Button/RegularButton';
import { GlassBorder } from './tma/components/GlassEffect';
import HeaderButton from './tma/components/PanelHeader/HeaderButton';
import SplitViewContext from './tma/components/SplitView/context';
import { BumperFrame, BumperPlate, bumperFrameImage, platePreviewDuration } from './BumperPlate';
import GarageAppearance from './GarageAppearance';
import { cars, GarageBackdrop } from './GarageBackdrop';
import TabBar from './tma/components/TabBar';
import SpinIcon from './icons/slots.svg?react';
import GarageIcon from './icons/car-sport.svg?react';
import MarketIcon from './icons/pricetag.svg?react';
import ShopIcon from './icons/shop.svg?react';
import WalletIcon from './icons/wallet.svg?react';
import PlusIcon from './icons/plus.svg?react';
import App, { request } from '../main';
import './garage.css';

const garageTabs = [
  { label: 'Прокрутка', icon: <SpinIcon aria-hidden="true" /> },
  { label: 'Гараж', icon: <GarageIcon aria-hidden="true" />, section: 'garage' },
  { label: 'Маркет', icon: <MarketIcon aria-hidden="true" />, section: 'market' },
];

const initialCar = cars.find(car => car.key === new URLSearchParams(location.search).get('skin')) ?? cars[1];

const demoPlates = [
  ['А777МР', '77'],
  ['М505КТ', '96'],
  ['К888ХР', '99'],
  ['Т171СА', '177'],
];
const spinDuration = 2100;
const cameraDuration = 2620;
const zoom = [
  { transform: 'scale(1)', easing: 'cubic-bezier(.36,.03,.24,1)' },
  { transform: 'scale(1.38)', offset: .66 },
  { transform: 'scale(1.38)', offset: .84, easing: 'ease-in-out' },
  { transform: 'scale(1)' },
];

function Garage() {
  const scene = useRef(null);
  const engine = useRef(null);
  const popup = useRef(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopClosing, setShopClosing] = useState(false);
  const carSelection = useRef(0);
  const appearanceWrite = useRef(Promise.resolve());
  const platePreviewTimer = useRef(0);
  const frameSelection = useRef(0);
  const [page, setPage] = useState(() => new URLSearchParams(location.search).get('view') === 'garage' ? 'appearance' : 'spin');
  const [car, setCar] = useState(initialCar);
  const [frame, setFrame] = useState(null);
  const zhiguliPreview = car.key === 'zhiguli';
  const activeSpin = useRef(false);
  const zoomAnimation = useRef(null);
  const revealTimer = useRef(0);
  const readyTimer = useRef(0);
  const run = useRef(0);
  const [reelTarget, setReelTarget] = useState(null);
  const [plate, setPlate] = useState(['М505КТ', '96']);
  const [ready, setReady] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    appearanceWrite.current = appearanceWrite.current
      .then(() => request('action/appearance', { skin: car.key }))
      .catch(() => {});
  }, [car.key]);

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.src = car.image;

    image.decode()
      .then(() => { if (active) setReady(true); })
      .catch(() => { if (active) setLoadError(true); });

    return () => {
      active = false;
    };
  }, [car.image]);

  useEffect(() => {
    return () => {
      clearTimeout(revealTimer.current);
      clearTimeout(readyTimer.current);
      clearTimeout(platePreviewTimer.current);
      zoomAnimation.current?.cancel();
    };
  }, []);

  function openShop() {
    if (popup.current.open) return;
    setShopOpen(true);
    popup.current.showModal();
  }

  function closeShop() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      popup.current.close();
    } else {
      setShopClosing(true);
    }
  }

  function openGarageTab(index) {
    const section = garageTabs[index]?.section;
    if (index === 0 || section === 'garage') setPage(section === 'garage' ? 'appearance' : 'spin');
    if (section === 'market') setPage('market');
  }

  async function selectCar(next) {
    const selection = ++carSelection.current;
    if (next.key === car.key) return;

    const image = new Image();
    image.src = next.image;
    await image.decode().catch(() => {});

    const applyCar = () => {
      if (selection !== carSelection.current) return;
      setReady(false);
      setLoadError(false);
      setCar(next);
      const url = new URL(location.href);
      url.searchParams.set('skin', next.key);
      history.replaceState(null, '', url);
    };

    if (selection !== carSelection.current) return;
    if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(applyCar));
    } else {
      applyCar();
    }
  }

  function selectPlate(next) {
    if (next === reelTarget || (!reelTarget && next === plate)) return;
    clearTimeout(platePreviewTimer.current);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlate(next);
      setReelTarget(null);
      return;
    }

    setReelTarget(next);
    platePreviewTimer.current = window.setTimeout(() => {
      setPlate(next);
      setReelTarget(null);
    }, platePreviewDuration + 50);
  }

  async function selectFrame(next) {
    const selection = ++frameSelection.current;
    if (next === frame) return;
    if (next) {
      const image = new Image();
      image.src = bumperFrameImage(next.key);
      try {
        await image.decode();
      } catch {
        return;
      }
    }
    if (selection === frameSelection.current) setFrame(next);
  }

  function spin() {
    if (!ready || activeSpin.current || reelTarget) return;
    activeSpin.current = true;

    const target = demoPlates[run.current % demoPlates.length];
    run.current += 1;
    setRolling(true);
    setAnnouncement('');
    engine.current.currentTime = 0;
    engine.current.play().catch(() => {});
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    zoomAnimation.current?.cancel();
    if (!reducedMotion) {
      setReelTarget(target);
      zoomAnimation.current = scene.current.animate(zoom, cameraDuration);
    }

    revealTimer.current = window.setTimeout(() => {
      setPlate(target);
      setReelTarget(null);
      setAnnouncement(`Выпал номер ${target.join(' ')}`);
    }, spinDuration);

    readyTimer.current = window.setTimeout(() => {
      activeSpin.current = false;
      setRolling(false);
    }, reducedMotion ? spinDuration : cameraDuration);
  }

  return (
    <>
      <TmaScope skin="apple" scheme="dark" className="garage">
        <main className="garage-stage" data-page={page} data-skin={car.key}>
          <div className="garage-header">
            <RegularButton
              variant="filled"
              label={<span className="garage-shop-label"><ShopIcon aria-hidden="true" />Магазин</span>}
              whileTap={undefined}
              onClick={openShop}
            />
            <div className="garage-balance" role="group" aria-label="Баланс">
              <GlassBorder />
              <WalletIcon aria-hidden="true" />
              <span>0 ₽</span>
              <HeaderButton
                variant="regular"
                aria-label="Пополнить баланс"
                whileTap={undefined}
                onClick={openShop}
              >
                <PlusIcon aria-hidden="true" />
              </HeaderButton>
            </div>
          </div>
          <div className="garage-scene" data-skin={car.key} ref={scene}>
            <GarageBackdrop image={car.image} />
            <BumperPlate plate={plate} target={reelTarget} worn={zhiguliPreview} preview={Boolean(reelTarget) && !rolling} />
            {frame && <BumperFrame frame={frame.key} />}
            <svg
              className={rolling ? 'garage-lamps garage-lamps--blink' : 'garage-lamps'}
              viewBox="0 0 941 1672"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="lamp-core">
                  <stop offset="0" stopColor={zhiguliPreview ? '#fffdf3' : '#f7fcff'} />
                  <stop offset=".68" stopColor={zhiguliPreview ? '#fff1d2' : '#e1efff'} stopOpacity=".84" />
                  <stop offset="1" stopColor={zhiguliPreview ? '#ffd195' : '#aac9ef'} stopOpacity=".3" />
                </radialGradient>
                <radialGradient id="lamp-halo">
                  <stop offset="0" stopColor={zhiguliPreview ? '#ffe8b5' : '#dcecff'} stopOpacity=".7" />
                  <stop offset=".55" stopColor={zhiguliPreview ? '#ffd390' : '#92b8ec'} stopOpacity=".26" />
                  <stop offset="1" stopColor={zhiguliPreview ? '#ffba6b' : '#8aaef8'} stopOpacity="0" />
                </radialGradient>
              </defs>
              {zhiguliPreview ? (
                <>
                  <ellipse cx="750" cy="865" rx="132" ry="61" fill="url(#lamp-halo)" />
                  <rect x="689" y="831" width="121" height="70" rx="8" fill="url(#lamp-core)" />
                </>
              ) : (
                <>
                  <ellipse cx="187" cy="862" rx="150" ry="61" fill="url(#lamp-halo)" />
                  <ellipse cx="754" cy="862" rx="150" ry="61" fill="url(#lamp-halo)" />
                  <path d="M92 837Q180 834 278 846L289 892Q181 889 91 885Z" fill="url(#lamp-core)" />
                  <path d="M849 837Q761 834 663 846L652 892Q760 889 850 885Z" fill="url(#lamp-core)" />
                </>
              )}
            </svg>
          </div>
          {page === 'appearance' ? (
            <GarageAppearance
              car={car}
              plate={reelTarget ?? plate}
              frame={frame}
              plates={demoPlates}
              rolling={rolling}
              onCar={selectCar}
              onPlate={selectPlate}
              onFrame={selectFrame}
            />
          ) : (
            <div className="garage-controls">
              {loadError && <p role="alert">гараж не загрузился</p>}
              <RegularButton
                variant="filled"
                label="Крутить"
                isShine
                whileTap={undefined}
                onClick={spin}
                disabled={!ready || rolling || Boolean(reelTarget)}
                aria-busy={rolling}
              />
            </div>
          )}
          <div className="garage-market" hidden={page !== 'market'}>
            <App marketOnly active={page === 'market'} />
          </div>
          <nav className="garage-navigation" aria-label="Разделы игры">
            <TabBar
              tabs={garageTabs.map(({ label, icon }) => ({ label, icon }))}
              defaultIndex={page === 'market' ? 2 : page === 'appearance' ? 1 : 0}
              onChange={openGarageTab}
            />
          </nav>
          <audio ref={engine} src={car.sound} preload="auto" />
          <p className="garage-status" role="status">{announcement}</p>
        </main>
      </TmaScope>
      <dialog
        className="garage-shop-popup"
        data-skin={car.key}
        ref={popup}
        aria-label="Магазин"
        data-closing={shopClosing || undefined}
        onClose={() => {
          setShopOpen(false);
          setShopClosing(false);
        }}
        onCancel={event => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          closeShop();
        }}
        onAnimationEnd={event => {
          if (shopClosing && event.target === event.currentTarget && event.animationName === 'garage-shop-out') {
            popup.current.close();
          }
        }}
        onClick={event => {
          if (event.target === event.currentTarget) closeShop();
        }}
      >
        <GlassBorder />
        <div className="garage-shop-panel">
          {shopOpen && (
            <SplitViewContext.Provider value={{ paneRef: popup }}>
              <App shopOnly />
            </SplitViewContext.Provider>
          )}
        </div>
      </dialog>
    </>
  );
}

createRoot(document.getElementById('garage-root')).render(<Garage />);
