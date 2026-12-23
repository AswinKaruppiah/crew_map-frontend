import { useEffect, useRef, useState } from "react";

// Like useAnimatedLngLat, for many dots at once: `targets` is
// { [key]: [lng, lat] }, and each one glides from where it's shown now to its
// new target over `duration` ms. Returns the shown positions, same keys.
export default function useAnimatedLngLats(targets, duration = 1000) {
  const [current, setCurrent] = useState(targets);
  const currentRef = useRef(targets);

  useEffect(() => {
    const from = currentRef.current;
    const start = performance.now();
    let frame;

    const step = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const next = {};
      for (const key in targets) {
        const a = from[key];
        const b = targets[key];
        // Nothing to glide from (new) or to (location lost) — jump.
        next[key] =
          a && b ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : b;
      }
      currentRef.current = next;
      setCurrent(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [targets, duration]);

  return current;
}
