import { audio } from './audio.ts';

/** Google's public demo units. Real ids come from VITE_ADMOB_REWARDED_IOS at build time. */
const TEST_REWARDED_IOS = 'ca-app-pub-3940256099942544/1712485313';
const LOAD_WAIT_MS = 8000;

type AdMobModule = typeof import('@capacitor-community/admob');

let modulePromise: Promise<AdMobModule> | null = null;
let ready: Promise<boolean> | null = null;
let prepared: Promise<boolean> | null = null;

function unitId(): string {
  const value = import.meta.env?.VITE_ADMOB_REWARDED_IOS;
  return typeof value === 'string' && value.trim() ? value.trim() : TEST_REWARDED_IOS;
}

function usingTestUnit(): boolean {
  return unitId() === TEST_REWARDED_IOS;
}

function load(): Promise<AdMobModule> {
  modulePromise ??= import('@capacitor-community/admob');
  return modulePromise;
}

async function start(muted: boolean): Promise<boolean> {
  const { AdMob, AdmobConsentStatus } = await load();
  try {
    let consent = await AdMob.requestConsentInfo();
    if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
      consent = await AdMob.showConsentForm();
    }
    if (consent.canRequestAds === false) return false;
  } catch {
    // No consent message is published for this app: Google allows requesting ads.
  }
  try {
    const tracking = await AdMob.trackingAuthorizationStatus();
    if (tracking.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
  } catch {
    // The prompt is optional; ads still run without the advertising id.
  }
  await AdMob.initialize();
  await AdMob.setApplicationMuted({ muted }).catch(() => undefined);
  return true;
}

function prepare(): Promise<boolean> {
  prepared = (async () => {
    if (!ready || !(await ready)) return false;
    const { AdMob } = await load();
    try {
      await AdMob.prepareRewardVideoAd({ adId: unitId(), isTesting: usingTestUnit() });
      return true;
    } catch {
      return false;
    }
  })();
  return prepared;
}

export function initNativeAds(muted: boolean): void {
  if (ready) return;
  ready = start(muted).catch(() => false);
  void prepare();
}

export function syncNativeAdSound(muted: boolean): void {
  if (!ready) return;
  void ready.then(async (ok) => {
    if (!ok) return;
    const { AdMob } = await load();
    await AdMob.setApplicationMuted({ muted }).catch(() => undefined);
  });
}

function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    void promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/**
 * Plays a rewarded video. Resolves true when the reward is earned, false when the player closes it early.
 * When no ad can be loaded (offline, no fill), resolves true: the player is not punished for an empty ad slot.
 */
export async function requestNativeRewardedAd(): Promise<boolean> {
  if (!ready) initNativeAds(false);
  const loaded = await within(prepared ?? prepare(), LOAD_WAIT_MS, false);
  if (!loaded) {
    void prepare();
    return true;
  }
  const { AdMob } = await load();
  audio.duck(true);
  try {
    await AdMob.showRewardVideoAd();
    return true;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    // Closed before the reward: no revive. Any other failure is ours, so the player still gets it.
    return code !== 'REWARDED_AD_CANCELLED';
  } finally {
    audio.duck(false);
    void prepare();
  }
}
