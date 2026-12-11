/**
 * Rewarded-ad boundary.
 * The overlay in `AdOverlay` is a 3-second mock. Replace this function with a real SDK
 * (AdMob, Unity Ads, ironSource, …) and resolve true only when the reward is earned.
 */
export async function requestRewardedAd(): Promise<boolean> {
  return true;
}
