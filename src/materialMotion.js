import { useEffect, useLayoutEffect } from 'react';
import { gsap } from 'gsap';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useMaterialMotion(page, main) {
  useLayoutEffect(() => {
    if (reduced() || !main.current) return;
    const context = gsap.context(() => {
      gsap.fromTo(main.current, { autoAlpha: .65, y: 7 }, {
        autoAlpha: 1, y: 0, duration: .27, ease: 'power2.out', clearProps: 'opacity,visibility,transform',
      });
    });
    return () => context.revert();
  }, [page, main]);

  useEffect(() => {
    function press(event) {
      if (event.button !== 0 || reduced()) return;
      const button = event.target.closest('button:not(:disabled)');
      if (!button?.closest('.app-shell')) return;
      const { left, top, width, height } = button.getBoundingClientRect();
      const x = event.clientX - left;
      const y = event.clientY - top;
      const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const layer = document.createElement('span');
      layer.className = 'md-ripple';
      layer.setAttribute('aria-hidden', 'true');
      Object.assign(layer.style, { left: x - radius + 'px', top: y - radius + 'px',
        width: radius * 2 + 'px', height: radius * 2 + 'px' });
      button.append(layer);
      const animation = layer.animate([
        { transform: 'scale(0)', opacity: .16 },
        { transform: 'scale(1)', opacity: .1, offset: .78 },
        { transform: 'scale(1)', opacity: 0 },
      ], { duration: 420, easing: 'cubic-bezier(.2, 0, 0, 1)' });
      animation.onfinish = () => layer.remove();
      animation.oncancel = () => layer.remove();
    }
    document.addEventListener('pointerdown', press);
    return () => document.removeEventListener('pointerdown', press);
  }, []);
}
