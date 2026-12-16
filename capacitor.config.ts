import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.uzel7.shchitovaya50hz',
  appName: 'Щитовая 50 Гц',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#070809'
  }
};

export default config;
