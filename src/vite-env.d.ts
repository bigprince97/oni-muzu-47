/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_TEST_MODE?: string;
  readonly VITE_CONTACT_EMAIL?: string;
  readonly VITE_API_BASE?: string;
  readonly VITE_PUBLIC_URL?: string;
  readonly VITE_ADMOB_REWARDED_IOS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
