import React, { useLayoutEffect, useRef } from 'react';
import { countries } from './catalog.js';
import { animateSlot, SlotGlyphs } from './SlotGlyphs.jsx';
import './plates.css';

function PlateMark({ country, code }) {
  return <span className="plate-mark">
    {country === 'KZ' && <img src="/art/kz.svg" alt="" />}
    <span>{code}</span>
    {country === 'RU' && <i className="flag-ru" />}
  </span>;
}

export default function Plate({ plate, large = false, animation }) {
  const { country, serial, region } = plate;
  const config = countries[country];
  const element = useRef(null);
  const alphabet = country === 'RU' ? 'АВЕКМНОРСТУХ' : 'ABCEHKMOPTXY';
  useLayoutEffect(() => {
    if (animation) return animateSlot(element.current, animation);
  }, [animation]);
  const glyphs = (value, previous) => <SlotGlyphs value={value} previous={animation ? previous ?? '' : undefined} alphabet={alphabet} />;
  return <div ref={element} className={'plate plate-' + country.toLowerCase() + (large ? ' plate-large' : '') + (!region ? ' plate-no-region' : '')}
    role="img" aria-label={[serial, region, config.name].filter(Boolean).join(', ')}>
    <div className="plate-face" aria-hidden="true">
      {country === 'KZ' && <PlateMark country={country} code={config.code} />}
      {country === 'AE' && <>
        <div className="plate-series">{glyphs(region, animation?.from.region)}</div>
        <div className="plate-origin"><span lang="ar" dir="rtl">الإمارات<br />أبوظبي</span><abbr>U.A.E A.D</abbr></div>
      </>}
      <div className="plate-serial">{glyphs(serial, animation?.from.serial)}</div>
      {country === 'RU' ? <div className="plate-region">
        <b>{glyphs(region, animation?.from.region)}</b><PlateMark country={country} code={config.code} />
      </div> : country === 'KZ' ? (region && <div className="plate-region">{glyphs(region, animation?.from.region)}</div>) :
        country !== 'AE' && <div className="plate-region">
          {region && <b>{glyphs(region, animation?.from.region)}</b>}<PlateMark country={country} code={config.code} />
        </div>}
      {country === 'RU' && <><i className="bolt bolt-first" /><i className="bolt bolt-last" /></>}
    </div>
  </div>;
}
