import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.maajankiweb.clientkhata',
  appName: 'ClientKhata',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/ClientKhataDB',
      iosIsEncryption: false,
      androidIsEncryption: false,
    },
  },
};

export default config;
