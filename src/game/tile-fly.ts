import type { TrayItem } from './logic.ts';
import { arrangeTray, type TrayGhost } from './tray-clear.ts';

/** Board-to-tray flight. Long enough to follow the card, still not a click lock. */
export const FLY_MS = 400;

/** Leaves gently, arrives softly. A short scale settle after this is the bounce. */
export const FLY_EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

export type FlyKeyframe = {
  transform: string;
  offset?: number;
  easing?: string;
};

/** Travel, a light scale bounce, then the exact slot so the real tile can take over. */
export function flyMotion(from: FlyRect, dest: FlyRect): { keyframes: FlyKeyframe[]; duration: number; fill: 'forwards' } {
  const scale = dest.width / from.width;
  const landed = `translate3d(${dest.left}px, ${dest.top}px, 0) scale(${scale})`;
  return {
    keyframes: [
      {
        transform: `translate3d(${from.left}px, ${from.top}px, 0) scale(1)`,
        easing: FLY_EASE,
      },
      {
        transform: `translate3d(${dest.left}px, ${dest.top}px, 0) scale(${scale * 1.04})`,
        offset: 0.88,
        easing: 'ease-out',
      },
      { transform: landed },
    ],
    duration: FLY_MS,
    fill: 'forwards',
  };
}

export type FlyRect = { left: number; top: number; width: number; height: number };

export type TileFly = {
  id: string;
  uid: string;
  type: number;
  from: FlyRect;
  /** Tray slot to land in. Null when the card is flying to the holding row. */
  slot: number | null;
  holdId: string | null;
  startedAt: number;
};

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function visibleFlies(flies: readonly TileFly[], now: number): TileFly[] {
  return flies.filter((fly) => now - fly.startedAt < FLY_MS);
}

/** Where the new card sits after it joins its pair and neighbors shift right. */
export function destinationSlot(
  presentation: readonly TrayItem[],
  uid: string,
  ghosts: readonly TrayGhost[],
  previous: ReadonlyMap<string, number>,
  now: number,
): number {
  const placed = arrangeTray(presentation, ghosts, now, previous);
  const slot = placed.slotOf.get(uid);
  if (slot != null) return slot;
  const index = presentation.findIndex((item) => item.uid === uid);
  return index >= 0 ? index : 0;
}

export function clearDelayForFly(flying: boolean): number {
  return flying ? FLY_MS : 0;
}
