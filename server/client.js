export const HOSTS = Object.freeze({
  app: 'app.small-improvements.com',
  eu: 'eu.small-improvements.com',
});

export const ID_PATTERN = /^[A-Za-z0-9_*-]{1,64}$/;
const ID = '[A-Za-z0-9_*-]{1,64}';

const ROUTES = Object.freeze([
  { pattern: new RegExp('^/api/v2/users/me$'), query: [] },
  { pattern: new RegExp('^/api/v2/unified-feedback/(your|you-provided)$'), query: [] },
  { pattern: new RegExp(`^/api/v2/unified-feedback/(details|details-you-provided)/${ID}$`), query: [] },
  {
    pattern: new RegExp('^/api/v2/praise$'),
    query: ['authorId', 'recipientId', 'startDate', 'endDate', 'limit', 'offset'],
  },
  { pattern: new RegExp('^/api/v2/review/yourReviews$'), query: [] },
  { pattern: new RegExp(`^/api/v2/review/${ID}$`), query: [] },
]);

export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

export class SiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'SiError';
    this.status = status;
  }
}

export function resolveRegion(value) {
  const region = (value ?? '').trim().toLowerCase() || 'app';
  if (!Object.hasOwn(HOSTS, region)) {
    throw new SiError('Invalid region. Use "app" (US/global) or "eu".');
  }
  return region;
}

function findRoute(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  if (/[\\%?#\s]|\/\.{1,2}(\/|$)/.test(path)) return null;
  return ROUTES.find((r) => r.pattern.test(path)) ?? null;
}

function statusMessage(status) {
  if (status === 401) return 'Small Improvements rejected the API token (401). Create a new token and update the extension settings.';
  if (status === 403) return 'The API token lacks permission for this resource (403).';
  if (status === 404) return 'Not found (404). Check the ID and the region setting.';
  if (status === 429) return 'Rate limited by Small Improvements (429). Try again later.';
  return `Small Improvements API returned HTTP ${status}.`;
}

export function createClient({ token, region, fetchFn = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES }) {
  if (typeof token !== 'string' || token.trim() === '') {
    throw new SiError('API token is missing. Set it in the extension settings.');
  }
  const host = HOSTS[resolveRegion(region)];
  const secret = token;

  const redact = (text) => {
    let s = String(text ?? '');
    if (secret) s = s.split(secret).join('[REDACTED]');
    return s.replace(/Bearer\s+[^\s"',]+/gi, 'Bearer [REDACTED]');
  };

  async function readCapped(res) {
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new SiError('Response exceeded size limit.');
    }
    if (!res.body) return '';
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new SiError('Response exceeded size limit.');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  }

  async function request(method, path, query = {}) {
    if (method !== 'GET') throw new SiError(`Method ${String(method)} is not allowed. This client is read-only.`);
    const route = findRoute(path);
    if (!route) throw new SiError('Path is not on the allowlist.');

    const url = new URL(`https://${host}${path}`);
    if (url.protocol !== 'https:' || url.hostname !== host || url.pathname !== path) {
      throw new SiError('Path is not on the allowlist.');
    }
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (!route.query.includes(key)) throw new SiError(`Query parameter "${key}" is not allowed for this path.`);
      url.searchParams.set(key, String(value));
    }

    let res;
    try {
      res = await fetchFn(url, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' },
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw new SiError('Request to Small Improvements timed out.');
      throw new SiError(redact(`Request to Small Improvements failed: ${err?.message ?? 'network error'}`));
    }

    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {});
      throw new SiError(statusMessage(res.status), res.status);
    }

    const text = await readCapped(res);
    try {
      return JSON.parse(text);
    } catch {
      throw new SiError('Small Improvements returned a response that is not JSON.');
    }
  }

  return {
    host,
    redact,
    get: (path, query) => request('GET', path, query),
    request,
  };
}
