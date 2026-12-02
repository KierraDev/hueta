import React from 'react';
import { gsap } from 'gsap';

export function animateSlot(node, animation) {
  const tracks = node.querySelectorAll('.slot-track');
  const duration = animation.duration / 1000;
  const line = gsap.timeline({ paused: true });
  tracks.forEach((track, i) => {
    const stop = duration * (.64 + .36 * (i + 1) / tracks.length);
    line.fromTo(track, { yPercent: 0 }, {
      yPercent: -100 + 100 / track.children.length,
      duration: stop,
      ease: 'power2.out',
    }, 0);
    line.fromTo(track, { filter: 'blur(1.7px)' }, {
      filter: 'blur(0px)',
      duration: stop * .4,
      ease: 'power1.inOut',
    }, stop * .6);
  });
  line.play(Math.min(line.duration(), (performance.now() - animation.startedAt) / 1000));
  return () => line.kill();
}

export function SlotGlyphs({ value, previous, alphabet }) {
  return <>{Array.from(value, (symbol, i) => {
    if (symbol === ' ') return <span className="slot-space" key={i} />;
    const digit = /[0-9]/.test(symbol);
    const category = digit ? ' is-digit' : ' is-letter';
    if (previous === undefined) return <span className={'slot-glyph' + category} key={i}>{symbol}</span>;
    const bank = digit ? '0123456789' : alphabet;
    const previousSymbol = previous.padStart(value.length, ' ')[i];
    const start = bank.indexOf(previousSymbol ?? symbol);
    const travel = 13 + i * 2;
    const frames = Array.from({ length: travel }, (_, n) => bank[(Math.max(0, start) + n) % bank.length]);
    frames[0] = start >= 0 ? previousSymbol : bank[0];
    return <span className={'slot-window' + category} key={i}>
      <span className="slot-track">{[...frames, symbol].map((frame, index) => <span key={index}>{frame}</span>)}</span>
    </span>;
  })}</>;
}
