import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Placeholder id: set your own reverse-domain id before the first `cap add`, it is hard to change later.
  appId: 'com.example.citadelassault',
  appName: 'Công Thành',
  webDir: 'dist',
  backgroundColor: '#1a1420',
  android: { backgroundColor: '#1a1420' },
  ios: { backgroundColor: '#1a1420', contentInset: 'never' },
};

export default config;
