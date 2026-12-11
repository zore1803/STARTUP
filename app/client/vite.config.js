import os from 'node:os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// This computer's address on the Wi-Fi, so QR codes can be opened by phones.
function lanAddress() {
  const found = Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })))
    .filter((a) => !/virtual|vethernet|vmware|wsl|loopback/i.test(a.name) && !a.ip.startsWith('169.254.') && !a.ip.startsWith('192.168.56.'));
  return (found.find((a) => /wi-?fi|wlan|wireless/i.test(a.name)) || found[0])?.ip;
}

// Only "npm run demo" (vite --host) opens the app to other devices.
const shared = process.argv.includes('--host');
const ip = shared && lanAddress();

export default defineConfig({
  plugins: [react()],
  define: { __LAN_URL__: JSON.stringify(ip ? `http://${ip}:5180` : '') },
  server: { port: 5180, strictPort: true, proxy: { '/api': 'http://localhost:4000' } },
});
