/** Configure and inspect the one private Tailscale entry point for the admin. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

function port(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a TCP port between 1 and 65535`);
  }
  return value;
}

export const LOCAL_PORT = port('PORT', 5173);
export const HTTPS_PORT = port('TAILSCALE_HTTPS_PORT', 8445);
export const LOCAL_ORIGIN = `http://127.0.0.1:${LOCAL_PORT}`;

const candidates = [
  process.env.TAILSCALE_CLI,
  'C:\\Program Files\\Tailscale\\tailscale.exe',
  'C:\\Program Files (x86)\\Tailscale IPN\\tailscale.exe',
].filter(Boolean);

export function findTailscale() {
  const executable = candidates.find((candidate) => existsSync(candidate));
  if (!executable) throw new Error('Tailscale CLI was not found. Install Tailscale, then try again.');
  return executable;
}

function run(executable, args) {
  try {
    return execFileSync(executable, args, { encoding: 'utf8', windowsHide: true }).trim();
  } catch (error) {
    const detail = String(error?.stderr || error?.stdout || error?.message || error).trim();
    if (/access is denied|permission denied/i.test(detail)) {
      throw new Error('Tailscale access was denied. Run this command from PowerShell as Administrator.');
    }
    throw new Error(detail || `tailscale ${args.join(' ')} failed`);
  }
}

function readJson(executable, args) {
  const output = run(executable, args);
  try {
    return JSON.parse(output || '{}');
  } catch {
    throw new Error(`Tailscale returned invalid JSON for: tailscale ${args.join(' ')}`);
  }
}

export function endpointSet(origin) {
  return {
    site: `${origin}/`,
    admin: `${origin}/#/admin`,
    ping: `${origin}/__admin/ping`,
    config: `${origin}/__admin/config`,
    publish: `${origin}/__admin/publish`,
    remote: `${origin}/__admin/remote`,
    weight: `${origin}/__admin/weight`,
    images: `${origin}/__admin/images`,
  };
}

export function tailscaleStatus() {
  const executable = findTailscale();
  const status = readJson(executable, ['status', '--json']);
  const backendState = String(status?.BackendState || 'Unknown');
  const dnsName = String(status?.Self?.DNSName || '').replace(/\.$/, '');
  const online = Boolean(status?.Self?.Online && status?.Self?.Active);
  const health = Array.isArray(status?.Health) ? status.Health.map(String) : [];

  if (backendState !== 'Running' || !dnsName) {
    const loggedOut = backendState === 'NeedsLogin' || backendState === 'NoState' || health.some((line) => /logged out/i.test(line));
    const reason = health[0] ? ` ${health[0]}` : '';
    throw new Error(
      loggedOut
        ? `Tailscale is logged out.${reason} Open Tailscale and sign in, then run npm run remote:fix.`
        : `Tailscale is not ready (${backendState}).${reason}`,
    );
  }

  return { executable, status, backendState, dnsName, online, health };
}

function serveMatches(value, dnsName) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const targetVariants = [
    LOCAL_ORIGIN,
    `http://localhost:${LOCAL_PORT}`,
    `127.0.0.1:${LOCAL_PORT}`,
    `localhost:${LOCAL_PORT}`,
  ];
  const hasTarget = targetVariants.some((target) => text.includes(target));
  const hasPort = text.includes(String(HTTPS_PORT));
  const hasHost = text.includes(dnsName) || !/\.ts\.net/i.test(text);
  return hasTarget && hasPort && hasHost;
}

function serveStatus(executable, dnsName) {
  try {
    const json = readJson(executable, ['serve', 'status', '--json']);
    return { configured: serveMatches(json, dnsName), raw: json, format: 'json' };
  } catch (jsonError) {
    const text = run(executable, ['serve', 'status']);
    return { configured: serveMatches(text, dnsName), raw: text, format: 'text', jsonError: jsonError.message };
  }
}

export function inspectRemote() {
  const { executable, backendState, dnsName, online, health } = tailscaleStatus();
  const serve = serveStatus(executable, dnsName);
  const origin = `https://${dnsName}:${HTTPS_PORT}`;
  const localEndpoints = endpointSet(LOCAL_ORIGIN);
  const remoteEndpoints = endpointSet(origin);

  return {
    configured: serve.configured,
    connected: online,
    backendState,
    health,
    httpsPort: HTTPS_PORT,
    localPort: LOCAL_PORT,
    target: LOCAL_ORIGIN,
    origin,
    adminUrl: remoteEndpoints.admin,
    endpoints: { local: localEndpoints, remote: remoteEndpoints },
  };
}

export function configureRemote() {
  const { executable } = tailscaleStatus();
  run(executable, ['serve', `--https=${HTTPS_PORT}`, '--bg', '--yes', LOCAL_ORIGIN]);
  const result = inspectRemote();
  if (!result.configured) {
    throw new Error(`Tailscale Serve did not retain HTTPS ${HTTPS_PORT} -> ${LOCAL_ORIGIN}`);
  }
  return result;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const result = process.argv.includes('--status') ? inspectRemote() : configureRemote();
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
