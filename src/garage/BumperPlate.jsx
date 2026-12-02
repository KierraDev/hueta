import { useId } from 'react';
import './BumperPlate.css';

const letters = 'АВЕКМНОРСТУХ';
const digits = '0123456789';
const regionSamples = ['77', '150', '96', '199', '50'];
const slots = [53, 114, 168, 222, 283, 337];
const divider = 378;
const mainBaseline = 94;
const regionBaseline = 71;
export const platePreviewDuration = 440;
// The bundled face draws numbers at about .96 em and letters at .73 em.
const letterSize = 58 / .73;
const numberSize = 76 / .96;
const regionSize = 58 / .96;

function Reel({ plateId, center, width, height, baseline, from, to, samples, fontSize, duration, delay = 0 }) {
  const strip = [from, ...samples, to];
  return (
    <svg x={center - width / 2} width={width} height={height} overflow="hidden">
      <mask id={`${plateId}-reel-mask-${center}`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <rect width={width} height={height} fill={`url(#${plateId}-reel-fade)`} />
      </mask>
      <g mask={`url(#${plateId}-reel-mask-${center})`}>
        <g
          className="garage-reel"
          style={{ animationDuration: `${duration}ms`, animationDelay: `${delay}ms`, '--reel-end': `${-(strip.length - 1) * height}px` }}
        >
          {strip.map((glyph, row) => (
            <text key={row} x={width / 2} y={baseline + row * height} fontSize={fontSize}>
              {glyph}
            </text>
          ))}
        </g>
      </g>
    </svg>
  );
}

export function BumperPlate({ plate, target, worn, preview }) {
  const plateId = useId();
  const [serial, region] = plate;

  return (
    <svg className="garage-plate" viewBox="0 0 520 112" aria-hidden="true">
      <defs>
        <linearGradient id={`${plateId}-reel-fade`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset=".10" stopColor="white" />
          <stop offset={preview ? ".95" : ".90"} stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        {worn && (
          <>
            <pattern id={`${plateId}-ink-wear`} width="79" height="43" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
              <path d="M5 8l9 1-4 2-6-1zM31 25l5-3 6 1-4 4zM68 35l7-1-2 4-5 1z" fill="#525252" />
              <circle cx="23" cy="4" r="1.8" fill="#171717" />
              <circle cx="59" cy="15" r="2" fill="#363636" />
            </pattern>
            <mask id={`${plateId}-worn-ink`} maskUnits="userSpaceOnUse" x="0" y="0" width="520" height="112">
              <rect width="520" height="112" fill="#f3f3f3" />
              <rect width="520" height="112" fill={`url(#${plateId}-ink-wear)`} />
            </mask>
          </>
        )}
      </defs>
      <g mask={worn ? `url(#${plateId}-worn-ink)` : undefined}>
        <rect x="4" y="4" width="512" height="104" rx="12" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d={`M${divider} 4V108`} stroke="currentColor" strokeWidth="3" />
        <g className="garage-plate-glyphs" data-preview={preview || undefined} key={target?.join(' ')}>
          {slots.map((center, index) => {
            const isDigit = index >= 1 && index <= 3;
            const fontSize = isDigit ? numberSize : letterSize;
            const pool = isDigit ? digits : letters;
            return target ? (
              <Reel
                key={index}
                plateId={plateId}
                center={center}
                width={62}
                height={112}
                baseline={mainBaseline}
                from={serial[index]}
                to={target[0][index]}
                samples={Array.from({ length: preview ? 1 : 5 }, (_, row) => pool[(row * 3 + index * 2) % pool.length])}
                fontSize={fontSize}
                duration={preview ? platePreviewDuration : 1650 + index * 41}
                delay={preview ? 0 : index * 24}
              />
            ) : (
              <text key={index} x={center} y={mainBaseline} fontSize={fontSize}>{serial[index]}</text>
            );
          })}
          {target ? (
            <Reel
              plateId={plateId}
              center={450}
              width={135}
              height={78}
              baseline={regionBaseline}
              from={region}
              to={target[1]}
              samples={preview ? regionSamples.slice(0, 1) : regionSamples}
              fontSize={regionSize}
              duration={preview ? platePreviewDuration : 1920}
              delay={preview ? 0 : 130}
            />
          ) : (
            <text x="450" y={regionBaseline} fontSize={regionSize}>{region}</text>
          )}
        </g>
        <text className="garage-plate-country" x="430" y="97">RUS</text>
        <path d="M469 77h36v7h-36z" fill="#faf6e9" />
        <path d="M469 84h36v7h-36z" fill="#22477d" />
        <path d="M469 91h36v7h-36z" fill="#c22027" />
        <rect x="469" y="77" width="36" height="21" fill="none" stroke="currentColor" strokeWidth=".65" />
      </g>
    </svg>
  );
}

export const bumperFrameImage = key => `/art/plate-frames/${key}.webp`;

export function BumperFrame({ frame }) {
  return <span aria-hidden="true" className="garage-bumper-frame"
    style={{ borderImageSource: `url(${bumperFrameImage(frame)})` }} />;
}
