import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      void AccessibilityInfo.isReduceMotionEnabled?.()
        .then(value => { if (active) setReduced(value); })
        .catch(() => undefined);
    } catch {
      // Some web runtimes do not expose reduced-motion detection.
    }
    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      value => { if (active) setReduced(value); }
    );
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}
