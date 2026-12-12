import { Capacitor } from '@capacitor/core';

/** True inside the iOS/Android app shell, false in a browser or in node tests. */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

/** Origin of the API. Empty on the web (same origin); the app build points at the deployed Worker. */
export function apiBase(): string {
  return clean(import.meta.env?.VITE_API_BASE);
}

/** Public web address used in share links. The app's own origin is capacitor://localhost. */
export function publicUrl(): string {
  const fixed = clean(import.meta.env?.VITE_PUBLIC_URL);
  if (fixed) return fixed;
  return typeof window === 'undefined' ? '' : window.location.origin;
}
