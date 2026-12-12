import type { TrayItem } from './logic.ts';
import { arrangeTray, type TrayGhost } from './tray-clear.ts';

/** Board-to-tray flight. Long enough to follow the card, still not a click lock. */
export const FLY_MS = 400;

/** Smooth glide from the pickup into the slot. The last keyframes ease out into the bounce. */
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

/** Pickup scale around the card's own center. */
const LIFT_SCALE = 1.08;
/** Screen-up nudge at lift-off. Small enough that a vertical drop still reads as straight. */
const LIFT_PX = 5;
/** One light overshoot on the slot, then the real tile takes over. */
const BOUNCE_SCALE = 1.06;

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
 * The flying element is sized to `from` and scaled from its top-left.
 * Shift by `-size * (scale - 1) / 2` so the visual center stays put.
 */
function poseCentered(centerX: number, centerY: number, scale: number, width: number, height: number): string {
  return pose(centerX - (width * scale) / 2, centerY - (height * scale) / 2, scale);
}

/**
 * Pick the card up, glide in a straight line to the slot, then a short bounce.
 * The last frame is the exact slot so the resting tile can replace it.
 */
export function flyMotion(from: FlyRect, dest: FlyRect): { keyframes: FlyKeyframe[]; duration: number; fill: 'forwards' } {
  const destScale = dest.width / from.width;
  const fromCenter = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
  const destCenter = { x: dest.left + dest.width / 2, y: dest.top + dest.height / 2 };
  const along = (t: number) => ({
    x: fromCenter.x + (destCenter.x - fromCenter.x) * t,
    y: fromCenter.y + (destCenter.y - fromCenter.y) * t,
  });
  const glideScale = (t: number) => {
    const progress = Math.min(1, Math.max(0, (t - 0.15) / 0.85));
    return LIFT_SCALE + (destScale - LIFT_SCALE) * progress;
  };
  const mid = along(0.42);
  const late = along(0.7);
  return {
    keyframes: [
      {
        transform: pose(from.left, from.top, 1),
        filter: SHADOW_REST,
        offset: 0,
        easing: FLY_EASE,
      },
      {
        transform: poseCentered(fromCenter.x, fromCenter.y - LIFT_PX, LIFT_SCALE, from.width, from.height),
        filter: SHADOW_LIFT,
        offset: 0.15,
        easing: FLY_EASE,
      },
      {
        transform: poseCentered(mid.x, mid.y, glideScale(0.42), from.width, from.height),
        filter: SHADOW_GLIDE,
        offset: 0.42,
        easing: FLY_EASE,
      },
      {
        transform: poseCentered(late.x, late.y, glideScale(0.7), from.width, from.height),
        filter: SHADOW_GLIDE,
        offset: 0.7,
        easing: 'ease-out',
      },
      {
        transform: poseCentered(destCenter.x, destCenter.y, destScale * BOUNCE_SCALE, from.width, from.height),
        filter: SHADOW_BOUNCE,
        offset: 0.88,
        easing: 'ease-out',
      },
      {
        transform: pose(dest.left, dest.top, destScale),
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
