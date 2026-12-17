import { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'motion/react';

/**
 * Animates a number from its previous value to the new one, so a figure that changes
 * (a balance after a payment, a headcount after approval) visibly moves. Renders the
 * final value immediately under reduced motion. `format` turns the number into text.
 */
export default function CountUp({ value, format = (n) => Math.round(n).toLocaleString(), duration = 0.9, className }) {
  const ref = useRef(null);
  const prev = useRef(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || value == null) return undefined;
    if (reduce) {
      node.textContent = format(value);
      prev.current = value;
      return undefined;
    }
    const controls = animate(prev.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { node.textContent = format(v); },
    });
    prev.current = value;
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);

  return <span ref={ref} className={className}>{value == null ? '' : format(reduce ? value : prev.current)}</span>;
}
