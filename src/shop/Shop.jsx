import { useId, useState } from 'react';
import { Calligraph } from 'calligraph';
import { ChevronDown } from 'lucide-react';
import { boosters, frames, money, packs } from '../catalog';
import { TmaScope } from '../garage/tma/Scope';
import { RegularButton } from '../garage/tma/components/Button/RegularButton';
import Cell from '../garage/tma/components/Cells';
import DropdownMenu from '../garage/tma/components/DropdownMenu';
import SectionList from '../garage/tma/components/SectionList';
import SegmentedControl from '../garage/tma/components/SegmentedControl';
import TopNotice from './TopNotice';
import TextField from '../garage/tma/components/TextField';
import starsIcon from './telegram-stars.svg';
import { FrameArt, FrameArtFilter } from './FrameArt';
import './shop.css';

const categories = ['Рубли', 'Бусты', 'Рамки'];
const durations = Array.from({ length: 10 }, (_, index) => `${15 * (index + 1)} мин`);
const customRate = packs[0];
const formatStars = new Intl.NumberFormat('ru-RU');

function quoteStars(amount) {
  const rubles = BigInt(amount || '0');
  const packageAmount = BigInt(customRate.amount);
  return (rubles * BigInt(customRate.stars) + packageAmount - 1n) / packageAmount;
}

function ProductArt({ name }) {
  return <img className="shop-product-art" src={`/art/${name}.webp`} alt="" width="50" height="50" />;
}

function Stars({ amount, unit = false }) {
  return (
    <span className="shop-button-content">
      <img className="shop-stars-icon" src={starsIcon} alt="" width="17" height="17" />
      <span>{amount}{unit ? ' Stars' : ''}</span>
    </span>
  );
}

export default function Shop({ me, pending, quantities, setQuantities, action, invoice, serverNow, timerLabel, notice, compact = false }) {
  const [category, setCategory] = useState(0);
  const frameFilter = useId();
  const [editingAmount, setEditingAmount] = useState(false);
  const [customAmount, setCustomAmount] = useState('');
  const starsQuote = formatStars.format(quoteStars(customAmount));
  const largeQuote = customAmount.length >= 7 || starsQuote.length > 3;

  return (
    <TmaScope skin="material" scheme="dark" className="shop-screen">
      <TopNotice message={notice} />
      <FrameArtFilter id={frameFilter} />
      {!compact && <h1>Магазин</h1>}
      <SegmentedControl segments={categories} onChange={setCategory} aria-label="Категории магазина" />
      <SectionList key={category} data-shop-group>
        <SectionList.Item aria-label={categories[category]}>
          {category === 0 && (
            <Cell data-shop-row data-shop-custom-amount data-amount-open={editingAmount || undefined} start={<ProductArt name="rub-custom" />} end={
              editingAmount ? (
                <div
                  className="shop-custom-quote"
                  data-large-quote={largeQuote || undefined}
                  onClick={event => event.currentTarget.querySelector('input')?.focus()}
                >
                  <div className="shop-quote-field">
                    <TextField
                      className="shop-custom-amount"
                      label="Количество рублей"
                      placeholder="0"
                      inputMode="numeric"
                      value={customAmount}
                      onChange={value => setCustomAmount(value.replace(/[^0-9]/g, ''))}
                      onKeyDown={event => {
                        if (event.key === 'Enter') event.target.blur();
                      }}
                      autoFocus
                    />
                  </div>
                  <svg className="shop-quote-equals" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M3 4.5h6M3 7.5h6" fill="none" stroke="currentColor" strokeLinecap="round" />
                  </svg>
                  <output aria-label="Стоимость в Stars">
                    <Stars
                      amount={largeQuote ? starsQuote : <Calligraph variant="number" animation="smooth">{starsQuote}</Calligraph>}
                      unit
                    />
                  </output>
                </div>
              ) : (
                <RegularButton variant="tinted" glassRim label="Введи кол-во" onClick={() => setEditingAmount(true)} />
              )
            }>
              <Cell.Text title="Своё количество" bold />
            </Cell>
          )}
          {category === 0 && packs.map(pack => (
            <Cell key={pack.key} data-shop-row start={<ProductArt name={pack.key} />} end={
              <RegularButton variant="tinted" glassRim data-shop-stars label={<Stars amount={pack.stars} unit />} disabled={pending} aria-busy={pending} onClick={() => invoice(pack.key)} />
            }>
              <Cell.Text title={money(pack.amount)} bold />
            </Cell>
          ))}
          {category === 1 && boosters.map(item => {
            const quantity = quantities[item.key] ?? 1;
            const remaining = (me.boostEnds?.[item.key] ?? 0) - serverNow;
            const duration = durations[quantity - 1];
            return (
              <Cell key={item.key} data-shop-row data-shop-boost start={<ProductArt name={item.key} />} end={
                <div className="shop-product-actions">
                  <DropdownMenu
                    compact
                    items={durations}
                    defaultItem={duration}
                    onChange={value => setQuantities(old => ({ ...old, [item.key]: durations.indexOf(value) + 1 }))}
                    trigger={ariaProps => (
                      <RegularButton
                        variant="gray"
                        label={<span className="shop-button-content">{duration}<ChevronDown size={14} aria-hidden="true" /></span>}
                        aria-label={`Количество: ${item.title}, ${duration}`}
                        {...ariaProps}
                      />
                    )}
                  />
                  <RegularButton
                    variant="gray"
                    label={<Calligraph variant="number" animation="smooth">{money(item.price * quantity)}</Calligraph>}
                    disabled={pending} aria-busy={pending}
                    onClick={() => action('boost', { key: item.key, quantity }, 'Добавлено ' + 15 * quantity + ' мин')}
                  />
                  <RegularButton
                    variant="tinted"
                    glassRim
                    data-shop-stars
                    label={<Stars amount={<Calligraph variant="number" animation="smooth">{item.stars * quantity}</Calligraph>} />}
                    aria-label={`Купить за ${item.stars * quantity} Stars`}
                    disabled={pending} aria-busy={pending}
                    onClick={() => invoice(item.key, quantity)}
                  />
                </div>
              }>
                <Cell.Text
                  title={item.title}
                  description={item.description}
                  caption={remaining > 0 ? 'Активен ещё ' + timerLabel(remaining) : 'Действует 15 мин за штуку'}
                  bold
                />
              </Cell>
            );
          })}
          {category === 2 && frames.map(frame => {
            const active = me.frame === frame.key;
            const owned = me.frames.includes(frame.key);
            const payStars = frame.stars && !owned;
            const label = active ? 'Установлена' : owned ? 'Установить' : payStars ? <Stars amount={frame.stars} unit /> : money(frame.price);
            return (
              <Cell key={frame.key} data-shop-row start={
                <FrameArt name={frame.key} filterId={frameFilter} />
              } end={
                <RegularButton
                  variant={payStars ? 'tinted' : 'gray'}
                  glassRim={Boolean(payStars)}
                  data-shop-stars={payStars ? true : undefined}
                  label={label}
                  disabled={pending || active}
                  aria-busy={pending && !active}
                  onClick={() => {
                    if (pending || active) return;
                    if (payStars) invoice(frame.key);
                    else action('frame', { key: frame.key }, 'Рамка установлена');
                  }}
                />
              }>
                <Cell.Text title={frame.title} bold />
              </Cell>
            );
          })}
        </SectionList.Item>
      </SectionList>
    </TmaScope>
  );
}
