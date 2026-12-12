import { audio } from './audio.ts';
import { initNativeAds, requestNativeRewardedAd, syncNativeAdSound } from './ads-native.ts';
import { isNativeApp } from './platform.ts';

type AdBreakPlacement = {
  breakStatus?: string;
};

type RewardedBreak = {
  type: 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAd: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (placementInfo: AdBreakPlacement) => void;
};

type AdConfigOptions = {
  preloadAdBreaks?: 'on';
  sound?: 'on' | 'off';
};

declare global {
  interface Window {
    adsbygoogle?: object[];
    adBreak?: (options: RewardedBreak) => void;
    adConfig?: (options: AdConfigOptions) => void;
  }
}

let scriptLoaded = false;
let scriptFailed = false;

function adsenseClient(): string {
  const value = import.meta.env?.VITE_ADSENSE_CLIENT;
  return typeof value === 'string' ? value.trim() : '';
}

function testMode(): boolean {
  return import.meta.env?.VITE_ADSENSE_TEST_MODE === 'true';
}

function ensureQueue(): void {
  window.adsbygoogle = window.adsbygoogle || [];
  window.adBreak = window.adBreak || ((options: RewardedBreak) => {
    window.adsbygoogle?.push(options);
  });
  window.adConfig = window.adConfig || ((options: AdConfigOptions) => {
    window.adsbygoogle?.push(options);
  });
}

/** True only after the AdSense script has loaded and `adBreak` can show a rewarded ad. */
export function liveRewardedAdsEnabled(): boolean {
  if (isNativeApp()) return true;
  if (!adsenseClient() || !scriptLoaded || scriptFailed || typeof window === 'undefined') return false;
  return typeof window.adBreak === 'function';
}

export function initAds(muted: boolean): void {
  if (isNativeApp()) {
    initNativeAds(muted);
    return;
  }
  const client = adsenseClient();
  if (!client || typeof document === 'undefined') return;
  ensureQueue();
  window.adConfig?.({
    preloadAdBreaks: 'on',
    sound: muted ? 'off' : 'on',
  });
  if (document.querySelector('script[data-om47-adsense]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.dataset.om47Adsense = 'true';
  if (testMode()) script.dataset.adbreakTest = 'on';
  script.onload = () => {
    scriptLoaded = true;
  };
  script.onerror = () => {
    scriptFailed = true;
    scriptLoaded = false;
  };
  document.head.appendChild(script);
}

export function syncAdSound(muted: boolean): void {
  if (isNativeApp()) {
    syncNativeAdSound(muted);
    return;
  }
  if (!adsenseClient() || typeof window === 'undefined' || typeof window.adConfig !== 'function') return;
  window.adConfig({ sound: muted ? 'off' : 'on' });
}

/**
 * Shows a rewarded revive ad when AdSense H5 Games Ads is configured and loaded.
 * Resolves true when the reward is earned.
 * Without a publisher ID, or when the script is blocked, resolves true so the existing
 * 3-second mock overlay can grant the same revive without hanging the game.
 */
export function requestRewardedAd(): Promise<boolean> {
  if (isNativeApp()) return requestNativeRewardedAd();
  const adBreak = typeof window === 'undefined' ? undefined : window.adBreak;
  if (!liveRewardedAdsEnabled() || typeof adBreak !== 'function') {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    let earned = false;
    const finish = (reward: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.duck(false);
      resolve(reward);
    };
    const timer = window.setTimeout(() => finish(false), 15000);
    audio.duck(true);
    try {
      adBreak({
        type: 'reward',
        name: 'revive',
        beforeAd: () => {
          audio.duck(true);
        },
        afterAd: () => {
          audio.duck(false);
        },
        beforeReward: (showAd) => {
          showAd();
        },
        adViewed: () => {
          earned = true;
        },
        adDismissed: () => {
          earned = false;
        },
        adBreakDone: (info) => {
          finish(earned || info?.breakStatus === 'viewed');
        },
      });
    } catch {
      finish(false);
    }
  });
}
