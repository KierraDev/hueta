import { TmaScope } from '../garage/tma/Scope';
import Text from '../garage/tma/components/Text';
import Tappable from '../garage/tma/components/Tappable';
import Cell from '../garage/tma/components/Cells';
import { cars, GarageBackdrop } from '../garage/GarageBackdrop';
import { BumperFrame, BumperPlate } from '../garage/BumperPlate';
import SectionList from '../garage/tma/components/SectionList';
import SegmentedControl from '../garage/tma/components/SegmentedControl';
import { RegularButton } from '../garage/tma/components/Button/RegularButton';
import TabBar from '../garage/tma/components/TabBar';
import SpinIcon from '../garage/icons/slots.svg?react';
import GarageIcon from '../garage/icons/car-sport.svg?react';
import HeaderButton from '../garage/tma/components/PanelHeader/HeaderButton';
import PlusIcon from '../garage/icons/plus.svg?react';
import MarketIcon from '../garage/icons/pricetag.svg?react';
import MarketPlate from './MarketPlate';
import { frames, money, rarities } from '../catalog';
import './vendor/ecore';
import './market.css';

const filters = ['stock', 'sale', 'auction', 'own'];
const tabs = [
  { label: 'Прокрутка', icon: <SpinIcon aria-hidden="true" /> },
  { label: 'Гараж', icon: <GarageIcon aria-hidden="true" /> },
  { label: 'Маркет', icon: <MarketIcon aria-hidden="true" /> },
];

function navigate(index) {
  if (index === 2) return;
  const url = new URL('/garage.html', location.href);
  const skin = new URLSearchParams(location.search).get('skin');
  if (skin) url.searchParams.set('skin', skin);
  if (index === 1) url.searchParams.set('view', 'garage');
  location.assign(url);
}

function MarketRow({ plate, detail, price, label, showPriceOnButton, disabled, onClick, seller }) {
  const rarity = rarities[plate.tier];
  const priceLabel = money(price);
  const rarityText = <span className={rarity.title === 'Легендарный' ? 'market-legendary' : undefined}
    style={{ color: rarity.color }}>{rarity.title}</span>;
  const title = seller && !seller.username
    ? <Tappable as="button" className="market-seller market-profile-trigger" aria-label="Открыть профиль продавца" onClick={seller.open}>{rarityText}</Tappable>
    : rarityText;
  return (
    <Cell data-market-row data-shop-row
      start={<div className="market-plate"><MarketPlate plate={plate} /></div>}
      end={label && <RegularButton variant="tinted" glassRim
        label={showPriceOnButton ? priceLabel : label}
        aria-label={showPriceOnButton ? `${label} за ${priceLabel}` : undefined}
        disabled={disabled} onClick={onClick} />}
    >
      <Cell.Text bold title={title}
        description={seller?.username
          ? <Tappable as="button" className="market-seller" onClick={seller.open}>@{seller.username}</Tappable>
          : showPriceOnButton ? detail : <>{priceLabel}{detail && <> · {detail}</>}</>}
        caption={seller?.username ? (showPriceOnButton ? detail : priceLabel) : undefined} />
    </Cell>
  );
}

function SellerBanner({ profile, demo, plate }) {
  const car = cars.find(item => item.key === profile.skin) ?? cars[0];
  const number = plate?.country === 'RU' ? [plate.serial.replace(/\s/g, ''), plate.region] : null;
  const frame = frames.find(item => item.key === profile.frame);
  return (
    <div className="market-profile-banner">
      <div className="market-profile-viewport">
        <div className="market-profile-scene" data-skin={car.key}>
          <GarageBackdrop image={car.image} />
          {number && <BumperPlate plate={number} worn={car.key === 'zhiguli'} />}
          {number && frame && <BumperFrame frame={frame.key} />}
        </div>
      </div>
      <div className="market-profile-caption">
        <Text variant="title2" weight="medium">{profile.username ? `@${profile.username}` : demo ? 'Профиль продавца' : profile.name}</Text>
        <Text variant="subheadline2">Номеров в коллекции: {profile.collections}</Text>
      </div>
    </div>
  );
}

export default function Market({ mainRef, me, market, lots, pending, serverNow, loadError, refresh, setDialog, onList, onProfile, embedded, view, profile, inventory, onBack, listedPlates, preview }) {
  const stock = market?.offers ?? [];
  const { filter, setFilter } = lots;
  const seconds = Math.max(0, Math.ceil(((market?.nextRestock ?? serverNow) - serverNow) / 1000));
  const restock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  const Surface = embedded ? 'section' : 'main';
  const isFeed = view === 'market';
  const listing = view === 'garage';
  const isProfile = view === 'profile' && Boolean(profile);
  const isDemoProfile = preview && ['701', '702', '703'].includes(profile?.id);
  const publicPlates = [...new Map([...(profile?.showcased ?? []), ...listedPlates].map(item => [item.id, item])).values()];
  const items = listing ? inventory : publicPlates;
  const empty = me && !(isFeed ? (filter === 'stock' ? stock.length : lots.items.length) : items.length);
  const title = isFeed ? 'Маркет' : listing ? 'Выставить номер' : 'Профиль';

  return (
    <TmaScope skin="material" scheme="dark" className="market-shell">
      <Surface className="market-screen" ref={mainRef} aria-label={title}>
        {!isFeed && <header className="market-header">
          <Text as="h1" variant="title2" weight="medium">{title}</Text>
          <RegularButton variant="tinted" glassRim label="Назад" onClick={onBack} />
        </header>}
        {isFeed && <SegmentedControl segments={['Поставка', 'Продажа', 'Аукцион', 'Мои']} defaultIndex={Math.max(0, filters.indexOf(filter))} onChange={index => setFilter(filters[index])} aria-label="Категории маркета" />}
        {isProfile && <SellerBanner profile={profile} demo={isDemoProfile} plate={publicPlates[0]} />}
        <div className="market-list">
          {isFeed && filter === 'stock' && market && <Text as="p" variant="subheadline2" className="market-restock">
            {seconds ? `До поставки ${restock}` : 'Обновляем остатки…'}
          </Text>}
          {empty ? <div className="market-empty">
            <e-core src="/art/market-empty.ecr" autoplay="" aria-hidden="true" />
            <Text variant="body" weight="medium">Здесь пока нет номеров</Text>
          </div> : <SectionList key={isFeed ? filter : view} data-shop-group>
            <SectionList.Item>
              {!me ? <Cell><Cell.Text title={loadError || 'Загружаем маркет…'} /></Cell> :
              !isFeed ? items.map(item => (
                <MarketRow key={item.id} plate={item} price={item.value} label={listing ? 'Выставить' : null}
                  disabled={pending} onClick={() => setDialog({ type: 'list', item })} />
              )) : filter === 'stock' ? stock.map(offer => (
                <MarketRow key={offer.key} plate={offer.plate} price={offer.price}
                  detail={offer.left ? `В наличии ${offer.left}` : 'Распродано'}
                  showPriceOnButton={Boolean(offer.left) && offer.bought < offer.limit}
                  label={offer.bought >= offer.limit ? 'Лимит' : offer.left ? 'Купить' : 'Распродано'}
                  disabled={pending || !offer.left || !seconds || offer.bought >= offer.limit}
                  onClick={() => setDialog({ type: 'stock-buy', offer, cycle: market.cycle, requestId: crypto.randomUUID() })} />
              )) : lots.items.map(lot => {
                const own = lot.seller === me.id;
                const auction = lot.kind === 'auction';
                return <MarketRow key={lot.id} plate={lot.plate} price={lot.price}
                  seller={!own || lot.sellerUsername ? { username: lot.sellerUsername, open: () => onProfile(lot.seller) } : undefined}
                  detail={auction ? `${Math.max(0, Math.ceil((lot.ends - serverNow) / 60000))} мин` : undefined}
                  showPriceOnButton={!own && lot.bidder !== me.id}
                  label={own ? 'Снять' : lot.bidder === me.id ? 'Твоя ставка' : auction ? 'Ставка' : 'Купить'}
                  disabled={pending || (own ? Boolean(lot.bidder) : lot.bidder === me.id)}
                  onClick={() => setDialog({ type: own ? 'cancel-lot' : auction ? 'bid' : 'buy', lot })} />;
              })}
            </SectionList.Item>
          </SectionList>}
        </div>
        {isFeed && <TmaScope skin="apple" scheme="dark" className="market-list-cta">
          <HeaderButton variant="regular" onClick={onList} aria-label="Выставить номер">
            <PlusIcon aria-hidden="true" />
          </HeaderButton>
        </TmaScope>}
        {loadError && <RegularButton variant="tinted" glassRim label="Повторить" onClick={refresh} />}
      </Surface>
      {!embedded && <nav className="market-nav" aria-label="Разделы игры">
        <TmaScope skin="apple" scheme="dark">
          <TabBar tabs={tabs} defaultIndex={2} onChange={navigate} />
        </TmaScope>
      </nav>}
    </TmaScope>
  );
}
