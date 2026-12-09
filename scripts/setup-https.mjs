#!/usr/bin/env node
/**
 * Generate a locally trusted HTTPS certificate using mkcert for ClientKhata phone/PWA access.
 * Installs certificates into ./certs/localhost.pem and ./certs/localhost-key.pem (gitignored).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';

const certsDir = path.resolve(process.cwd(), 'certs');
fs.mkdirSync(certsDir, { recursive: true });

const check = spawnSync('mkcert', ['-version'], { stdio: 'ignore' });
if (check.status !== 0) {
  console.error('mkcert is not installed on your PATH.');
  console.error('Install mkcert first:');
  console.error('  Windows (winget): winget install FiloSottile.mkcert');
  console.error('  macOS (Homebrew): brew install mkcert');
  console.error('  Linux (apt):      sudo apt install mkcert libnss3-tools');
  process.exit(1);
}

const hosts = new Set(['localhost', '127.0.0.1', '::1']);
for (const ifaces of Object.values(os.networkInterfaces())) {
  for (const info of ifaces || []) {
    if (info.family === 'IPv4' && !info.internal) {
      hosts.add(info.address);
    }
  }
}

const certOut = path.join(certsDir, 'localhost.pem');
const keyOut = path.join(certsDir, 'localhost-key.pem');

console.log('Installing local CA (may prompt for OS trust confirmation)...');
execSync('mkcert -install', { stdio: 'inherit' });

console.log(`Generating certificate for: ${Array.from(hosts).join(', ')}`);
execSync(`mkcert -cert-file "${certOut}" -key-file "${keyOut}" ${Array.from(hosts).join(' ')}`, {
  stdio: 'inherit',
});

console.log('\nDone! ClientKhata will now start with HTTPS automatically on npm start / npm run dev:server.');
