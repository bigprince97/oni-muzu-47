import type { TrayItem } from './logic.ts';
import { arrangeTray, type TrayGhost } from './tray-clear.ts';

/** Board-to-tray flight. Long enough to follow the card, still not a click lock. */
export const FLY_MS = 400;

/** Glide between lift-off and landing: quick out of the board, slowing into the tray. */
export const FLY_EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

export type FlyKeyframe = {
  transform: string;
  offset?: number;
  easing?: string;
};

/** Card grows a little as it is picked up. */
export const FLY_LIFT_SCALE = 1.08;
/** Squash and rebound when it lands in the slot. */
export const FLY_LAND_OVER = 1.07;
export const FLY_LAND_UNDER = 0.97;

/** Transform for a card drawn at `rect`, scaled by `grow` around its own centre and raised by `lift` px. */
function pose(rect: FlyRect, base: number, grow: number, lift = 0): string {
  const round = (value: number) => Math.round(value * 100) / 100;
  const dx = (rect.width * (grow - 1)) / 2;
  const dy = (rect.height * (grow - 1)) / 2;
  return `translate3d(${round(rect.left - dx)}px, ${round(rect.top - dy - lift)}px, 0) scale(${round(base * grow)})`;
}

/** Lift off the board, glide down, then squash and settle into the exact slot so the real tile can take over. */
export function flyMotion(from: FlyRect, dest: FlyRect): { keyframes: FlyKeyframe[]; duration: number; fill: 'forwards' } {
  const scale = dest.width / from.width;
  const lift = Math.min(10, from.height * 0.12);
  return {
    keyframes: [
      { transform: pose(from, 1, 1), easing: 'ease-out' },
      { transform: pose(from, 1, FLY_LIFT_SCALE, lift), offset: 0.16, easing: FLY_EASE },
      { transform: pose(dest, scale, FLY_LAND_OVER), offset: 0.74, easing: 'ease-in-out' },
      { transform: pose(dest, scale, FLY_LAND_UNDER), offset: 0.88, easing: 'ease-out' },
      { transform: pose(dest, scale, 1) },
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
