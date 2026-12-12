import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zoven.onimuzu47',
  appName: '鬼ムズ！47',
  webDir: 'dist',
  backgroundColor: '#ffc857',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    // The Worker sends no CORS headers; native HTTP lets the app call it from capacitor://localhost.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
