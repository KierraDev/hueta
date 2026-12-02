import { useId, useState } from 'react';
import { frames } from '../catalog';
import { FrameArt, FrameArtFilter } from '../shop/FrameArt';
import { BumperPlate } from './BumperPlate';
import { cars } from './GarageBackdrop';
import Checkmark from './icons/kit-checkmark.svg?react';
import { TmaScope } from './tma/Scope';
import Cell from './tma/components/Cells';
import SectionList from './tma/components/SectionList';
import SegmentedControl from './tma/components/SegmentedControl';
import '../shop/shop.css';

const categories = ['Машина', 'Номера', 'Рамки'];

export default function GarageAppearance({ car, plate, frame, plates, rolling, onCar, onPlate, onFrame }) {
  const [category, setCategory] = useState(0);
  const frameFilter = useId();
  const plateLabel = plate.join(' ');
  const options = [
    cars.map(item => ({
      key: item.key,
      label: item.title,
      selected: item.key === car.key,
      art: <span className="garage-picker-car-art" style={{ backgroundImage: `url(${item.image})` }} />,
      select: () => onCar(item),
    })),
    plates.map(item => ({
      key: item.join(' '),
      label: item.join(' '),
      selected: item.join(' ') === plateLabel,
      art: <span className="garage-picker-plate"><BumperPlate plate={item} /></span>,
      select: () => onPlate(item),
    })),
    frames.map(item => ({
      key: item.key,
      label: item.title,
      selected: frame?.key === item.key,
      art: <FrameArt name={item.key} filterId={frameFilter} />,
      select: () => onFrame(item),
    })),
  ][category];

  return (
    <TmaScope skin="material" scheme="dark" className="shop-screen garage-appearance">
      <FrameArtFilter id={frameFilter} />
      <SegmentedControl segments={categories} onChange={setCategory} aria-label="Параметры гаража" />
      <SectionList key={category} data-shop-group data-picker-category={category}>
        <SectionList.Item aria-label={categories[category]}>
          {options.map(option => (
            <Cell
              key={option.key}
              as="button"
              type="button"
              data-garage-tile
              aria-label={option.label}
              aria-pressed={option.selected}
              onClick={option.select}
              disabled={rolling}
            >
              <span className="garage-picker-visual">{option.art}</span>
              {category !== 1 && <span className="garage-picker-label">{option.label}</span>}
              {category !== 2 && <span className="garage-picker-check" aria-hidden="true"><Checkmark /></span>}
            </Cell>
          ))}
          {category === 2 && (
            <Cell
              as="button"
              type="button"
              data-garage-tile
              data-frame-clear
              aria-pressed={!frame}
              onClick={() => onFrame(null)}
              disabled={rolling}
            >
              <span className="garage-picker-label">Без рамки</span>
            </Cell>
          )}
        </SectionList.Item>
      </SectionList>
    </TmaScope>
  );
}
