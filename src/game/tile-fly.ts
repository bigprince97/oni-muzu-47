import type { TrayItem } from './logic.ts';
import { arrangeTray, type TrayGhost } from './tray-clear.ts';

/** Board-to-tray flight. Long enough to follow the card, still not a click lock. */
export const FLY_MS = 400;

/** Smooth glide for the lift and the arc. The landing keyframes ease out into the bounce. */
export const FLY_EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

export type FlyKeyframe = {
  transform: string;
  filter?: string;
  offset?: number;
  easing?: string;
};

const SHADOW_REST = 'drop-shadow(0 4px 3px rgba(48, 22, 8, 0.28))';
const SHADOW_LIFT = 'drop-shadow(0 18px 16px rgba(48, 22, 8, 0.45))';
const SHADOW_GLIDE = 'drop-shadow(0 14px 12px rgba(48, 22, 8, 0.38))';
const SHADOW_BOUNCE = 'drop-shadow(0 6px 5px rgba(48, 22, 8, 0.3))';
const SHADOW_SETTLE = 'drop-shadow(0 2px 2px rgba(48, 22, 8, 0.22))';

/** Slightly larger than the board tile while it is in the hand. */
const LIFT_SCALE = 1.06;
/** One light overshoot on the slot, then the real tile takes over. */
const BOUNCE_SCALE = 1.035;

function px(value: number): string {
  return `${Math.round(value * 100) / 100}px`;
}

function factor(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function pose(x: number, y: number, scale: number): string {
  return `translate3d(${px(x)}, ${px(y)}, 0) scale(${factor(scale)})`;
}

/**
 * Lift off like a physical card, arc to the slot, then a short bounce.
 * The last frame is the exact slot so the resting tile can replace it.
 */
export function flyMotion(from: FlyRect, dest: FlyRect): { keyframes: FlyKeyframe[]; duration: number; fill: 'forwards' } {
  const scale = dest.width / from.width;
  const dx = dest.left - from.left;
  const dy = dest.top - from.top;
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(64, Math.max(18, dist * 0.18));
  let pxDir = 0;
  let pyDir = -1;
  if (dist >= 1) {
    pxDir = -dy / dist;
    pyDir = dx / dist;
    if (pyDir > 0 || (pyDir === 0 && pxDir > 0)) {
      pxDir = -pxDir;
      pyDir = -pyDir;
    }
  }
  const point = (t: number, amount: number) => {
    const arc = 4 * t * (1 - t);
    return {
      x: from.left + dx * t + pxDir * lift * arc * amount,
      y: from.top + dy * t + pyDir * lift * arc * amount - lift * 0.28 * arc,
    };
  };
  const liftOff = {
    x: from.left + dx * 0.04 + pxDir * lift * 0.12,
    y: from.top - lift * 0.42,
  };
  const apex = point(0.48, 1);
  const approach = point(0.74, 0.28);
  return {
    keyframes: [
      {
        transform: pose(from.left, from.top, 1),
        filter: SHADOW_REST,
        offset: 0,
        easing: FLY_EASE,
      },
      {
        transform: pose(liftOff.x, liftOff.y, LIFT_SCALE),
        filter: SHADOW_LIFT,
        offset: 0.15,
        easing: FLY_EASE,
      },
      {
        transform: pose(apex.x, apex.y, LIFT_SCALE),
        filter: SHADOW_GLIDE,
        offset: 0.48,
        easing: 'cubic-bezier(0.22, 0.7, 0.3, 1)',
      },
      {
        transform: pose(approach.x, approach.y, scale * 1.04),
        filter: SHADOW_GLIDE,
        offset: 0.74,
        easing: 'ease-out',
      },
      {
        transform: pose(dest.left, dest.top - Math.min(6, lift * 0.1), scale * BOUNCE_SCALE),
        filter: SHADOW_BOUNCE,
        offset: 0.88,
        easing: 'ease-out',
      },
      {
        transform: pose(dest.left, dest.top, scale),
        filter: SHADOW_SETTLE,
        offset: 1,
      },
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
