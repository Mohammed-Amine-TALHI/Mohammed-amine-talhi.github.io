/** Keep the local admin alive and connect it to the fixed Tailscale Serve URL. */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const host = process.env.PORTFOLIO_HOST || '127.0.0.1';
const port = process.env.PORT || '5173';
const vite = resolve(root, 'node_modules/vite/bin/vite.js');
const configureTailscale = resolve(root, 'scripts/configure-tailscale.mjs');
const logFile = resolve(root, '.logs/remote-server.log');
let child;
let stopping = false;

mkdirSync(dirname(logFile), { recursive: true });

function log(message, level = 'log') {
  const line = `[${new Date().toISOString()}] ${message}`;
  console[level](message);
  try {
    appendFileSync(logFile, line + '\n', 'utf8');
  } catch {
    // Logging must never stop the server.
  }
}

function configurePrivateLink() {
  try {
    const output = execFileSync(process.execPath, [configureTailscale], {
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
    });
    const configured = JSON.parse(output);
    log(`Private admin: ${configured.adminUrl}`);
    return configured;
  } catch (error) {
    const detail = String(error?.stderr || error?.stdout || error?.message || error).trim();
    log(`Tailscale is not ready: ${detail}`, 'warn');
    log('Local admin stays available. Sign in to Tailscale, then run npm run remote:fix as Administrator.', 'warn');
    return null;
  }
}

function start() {
  configurePrivateLink();
  log(`Local admin: http://${host}:${port}/#/admin`);
  child = spawn(process.execPath, [vite, '--host', host, '--port', port, '--strictPort'], {
    cwd: root,
    env: { ...process.env, PORT: port },
    stdio: 'inherit',
    windowsHide: true,
  });

  child.once('exit', (code) => {
    if (stopping) process.exit(code ?? 0);
    log(`Admin server stopped (${code ?? 'unknown'}). Restarting in 3 seconds…`, 'error');
    setTimeout(start, 3000);
  });
}

function stop() {
  stopping = true;
  if (child && !child.killed) child.kill();
  else process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
start();
