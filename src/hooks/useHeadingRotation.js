import {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

// Animated style that turns a marker to `heading` (degrees from north) on a
// map rotated by `bearing`. Both are shared values, so it runs on the UI
// thread with no React re-renders. Hidden while heading is -1 (not known
// yet), so it never shows pointing north and then spinning round.
//
// Only the heading is smoothed; the map's rotation is applied as is, so when
// the map turns (e.g. the camera turning back after the center button) the
// marker turns with it on the same frame instead of trailing behind.
export default function useHeadingRotation(heading, bearing) {
  const smoothHeading = useSharedValue(0);
  const ready = useSharedValue(false);

  useAnimatedReaction(
    () => heading.get(),
    (target) => {
      if (target < 0) return;

      // First reading: point straight at it, no spin from 0°.
      if (!ready.get()) {
        smoothHeading.set(target);
        ready.set(true);
        return;
      }

      const current = smoothHeading.get();
      // Turn the short way round: 350° → 10° is +20°, not -340°.
      const delta = ((((target - current) % 360) + 540) % 360) - 180;
      smoothHeading.set(withTiming(current + delta, { duration: 200 }));
    },
  );

  return useAnimatedStyle(() => ({
    opacity: withTiming(ready.get() ? 1 : 0, { duration: 150 }),
    transform: [{ rotate: `${smoothHeading.get() - bearing.get()}deg` }],
  }));
}
