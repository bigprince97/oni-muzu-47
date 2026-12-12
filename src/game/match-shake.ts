/** A short thud at the start of a triple clear. Lands in the 120ms hold and finishes as the pop starts, inside the 380ms clear. */
export const MATCH_SHAKE_MS = 160;

export function tileShakePx(combo: number): number {
  if (combo >= 3) return 5;
  if (combo >= 2) return 4;
  return 3;
}

export function trayShakePx(combo: number): number {
  return combo >= 3 ? 3 : 2;
}

export function hapticMs(combo: number): number {
  return combo >= 2 ? 40 : 34;
}

export function shouldShake(reducedMotion: boolean): boolean {
  return !reducedMotion;
}

/** One short pulse. Missing or throwing vibrate (iPhone Safari) is ignored. */
export function pulseMatchHaptic(
  combo: number,
  vibrate: ((pattern: number | number[]) => boolean) | null | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator.vibrate?.bind(navigator),
): void {
  try {
    if (typeof vibrate !== 'function') return;
    vibrate(hapticMs(combo));
  } catch {
    /* This browser has no haptic API. */
  }
}
