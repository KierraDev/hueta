import { useEffect, useState } from 'react';
import { BumperPlate, platePreviewDuration } from '../garage/BumperPlate';
import Plate from '../Plate';

export default function MarketPlate({ plate, animate = false }) {
  const serial = plate.serial.replace(/\s/g, '');
  const isRussianPlate = plate.country === 'RU' && serial.length === 6 && /^[0-9]{2,3}$/.test(plate.region);
  const [rolling, setRolling] = useState(() => animate && isRussianPlate
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (!rolling) return;
    const finish = window.setTimeout(() => setRolling(false), platePreviewDuration + 50);
    return () => clearTimeout(finish);
  }, [rolling]);

  if (!isRussianPlate) return <Plate plate={plate} />;
  const number = [serial, plate.region];
  const openingNumber = ['А000АА', '0'.repeat(plate.region.length)];

  return (
    <span className="garage-picker-plate market-number" role="img" aria-label={`Номер ${serial} ${plate.region}`}>
      <BumperPlate plate={rolling ? openingNumber : number} target={rolling ? number : undefined} preview={rolling} />
    </span>
  );
}
