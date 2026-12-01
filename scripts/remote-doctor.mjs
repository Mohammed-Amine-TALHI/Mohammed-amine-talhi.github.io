/** Read-only health check for every GET endpoint used by the remote admin. */
import { endpointSet, inspectRemote, LOCAL_ORIGIN } from './configure-tailscale.mjs';
import { createServer } from 'vite';

const timeoutMs = Number(process.env.REMOTE_CHECK_TIMEOUT || 8000);
const checks = ['site', 'ping', 'config', 'publish', 'remote', 'weight', 'images'];
let temporaryServer = null;

if (process.argv.includes('--start-local')) {
  temporaryServer = await createServer({
    server: { host: '127.0.0.1', port: Number(new URL(LOCAL_ORIGIN).port), strictPort: true },
  });
  await temporaryServer.listen();
}

async function probe(name, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    return { name, url, ok: response.ok, status: response.status, ms: Date.now() - started };
  } catch (error) {
    const cause = error?.cause?.message ? `: ${error.cause.message}` : '';
    return { name, url, ok: false, status: 0, ms: Date.now() - started, error: error.message + cause };
  } finally {
    clearTimeout(timer);
  }
}

function print(scope, results) {
  console.log(`\n${scope}`);
  for (const item of results) {
    const mark = item.ok ? 'OK  ' : 'FAIL';
    const detail = item.status ? `HTTP ${item.status}` : item.error;
    console.log(`${mark}  ${item.name.padEnd(8)} ${String(detail).padEnd(24)} ${item.ms} ms  ${item.url}`);
  }
}

async function probeSet(scope, endpoints) {
  const results = await Promise.all(checks.map((name) => probe(name, endpoints[name])));
  print(scope, results);
  return results;
}

let failed = false;
const local = await probeSet('Local endpoints', endpointSet(LOCAL_ORIGIN));
failed ||= local.some((item) => !item.ok);

try {
  const remote = inspectRemote();
  console.log(`\nTailscale: ${remote.backendState}; mapping ${remote.configured ? 'configured' : 'NOT configured'}`);
  console.log(`Admin URL: ${remote.adminUrl}`);
  if (!remote.configured) failed = true;
  const remoteResults = await probeSet('Tailscale endpoints', remote.endpoints.remote);
  failed ||= remoteResults.some((item) => !item.ok);
} catch (error) {
  failed = true;
  console.error(`\nTailscale: FAIL — ${error.message}`);
}

console.log(failed ? '\nDoctor result: action required.' : '\nDoctor result: every endpoint is healthy.');
if (temporaryServer) await temporaryServer.close();
process.exitCode = failed ? 1 : 0;
