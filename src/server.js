import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { priceInKopecks } from './price.js';

const {
  PORT = '8080', APP_ENV = 'development', LOG_LEVEL = 'info',
  FEATURE_FILE = '/config/features.json', APP_VERSION = 'local',
  DEMO_FAIL_HEALTH = '0'
} = process.env;

let requests = 0;
let errors = 0;

async function offersEnabled() {
  try {
    const flags = JSON.parse(await readFile(FEATURE_FILE, 'utf8'));
    return flags.offers === true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

const server = createServer(async (request, response) => {
  const requestId = randomUUID();
  const path = new URL(request.url, 'http://localhost').pathname;
  const started = performance.now();
  requests++;
  response.setHeader('x-request-id', requestId);
  response.once('finish', () => {
    if (response.statusCode >= 500) errors++;
    if (LOG_LEVEL !== 'error' || response.statusCode >= 500) {
      console.log(JSON.stringify({
        requestId, method: request.method, path, environment: APP_ENV,
        status: response.statusCode, durationMs: Math.round(performance.now() - started)
      }));
    }
  });
  const json = (status, body) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body) + '\n');
  };
  try {
    if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
    if (path === '/health') {
      const healthy = DEMO_FAIL_HEALTH !== '1';
      return json(healthy ? 200 : 503, { status: healthy ? 'ok' : 'unavailable', version: APP_VERSION, environment: APP_ENV });
    }
    if (path === '/metrics') {
      response.writeHead(200, { 'content-type': 'text/plain; version=0.0.4' });
      return response.end(`http_requests_total ${requests}\nhttp_errors_total ${errors}\n`);
    }
    if (path === '/offers' && await offersEnabled()) {
      return json(200, { minutes: 90, currency: 'UAH', costInKopecks: priceInKopecks(90, 12_000) });
    }
    return json(404, { error: 'Not found' });
  } catch {
    return json(500, { error: 'Internal server error' });
  }
});

server.listen(Number(PORT), '0.0.0.0');
