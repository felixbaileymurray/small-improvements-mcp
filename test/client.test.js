import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, resolveRegion, SiError } from '../server/client.js';
import { TOKEN, ME, jsonResponse, mockFetch } from './helpers.js';

const make = (fetchFn, opts = {}) => createClient({ token: TOKEN, region: 'app', fetchFn, ...opts });

test('non-GET methods are rejected before any network call', async () => {
  const fetchFn = mockFetch({ '/api/v2/users/me': ME });
  const client = make(fetchFn);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'get', undefined]) {
    await assert.rejects(client.request(method, '/api/v2/users/me'), (e) => e instanceof SiError && /not allowed/.test(e.message));
  }
  assert.equal(fetchFn.calls.length, 0);
});

test('paths outside the allowlist are rejected before any network call', async () => {
  const fetchFn = mockFetch({});
  const client = make(fetchFn);
  const bad = [
    '/api/v2/feedback-cycles',
    '/api/v2/praise/abc',
    '/api/v2/users/me/',
    '/api/v2/users/me/../medium',
    '/api/v2/unified-feedback/details/../../users/medium',
    '/api/v2/unified-feedback/details/%2e%2e',
    '/api/v2/review/a/b',
    '/api/v2/api/v2/users/me',
    '//evil.example.com/api/v2/users/me',
    'https://evil.example.com/api/v2/users/me',
    'api/v2/users/me',
    '/api/v2/users/me?x=1',
    '/api/v2/users/me#frag',
    '/api/v2/unified-feedback/details/' + 'a'.repeat(65),
    '',
    null,
  ];
  for (const path of bad) {
    await assert.rejects(client.get(path), (e) => e instanceof SiError && /allowlist/.test(e.message), String(path));
  }
  assert.equal(fetchFn.calls.length, 0);
});

test('query parameters outside the per-path allowlist are rejected', async () => {
  const fetchFn = mockFetch({ '/api/v2/praise': [] });
  const client = make(fetchFn);
  await assert.rejects(client.get('/api/v2/praise', { foo: 'x' }), /not allowed/);
  await assert.rejects(client.get('/api/v2/users/me', { limit: 1 }), /not allowed/);
  assert.equal(fetchFn.calls.length, 0);
  await client.get('/api/v2/praise', { recipientId: 'u1', limit: 10, offset: 0, startDate: undefined });
  assert.equal(fetchFn.calls[0].url.search, '?recipientId=u1&limit=10&offset=0');
});

test('requests use HTTPS, the fixed host, GET, redirect:error, a timeout signal and bearer auth', async () => {
  const fetchFn = mockFetch({ '/api/v2/users/me': ME });
  await make(fetchFn).get('/api/v2/users/me');
  const { url, init } = fetchFn.calls[0];
  assert.equal(url.href, 'https://app.small-improvements.com/api/v2/users/me');
  assert.equal(init.method, 'GET');
  assert.equal(init.redirect, 'error');
  assert.ok(init.signal instanceof AbortSignal);
  assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
});

test('region selects the EU host and rejects anything else', async () => {
  const fetchFn = mockFetch({ '/api/v2/users/me': ME });
  const client = make(fetchFn, { region: 'eu' });
  await client.get('/api/v2/users/me');
  assert.equal(fetchFn.calls[0].url.hostname, 'eu.small-improvements.com');
  assert.equal(resolveRegion(''), 'app');
  assert.equal(resolveRegion(undefined), 'app');
  assert.equal(resolveRegion(' EU '), 'eu');
  for (const r of ['us', 'evil.com', 'app.evil.com', '${user_config.region}']) assert.throws(() => resolveRegion(r), SiError);
});

test('missing token fails closed', () => {
  assert.throws(() => createClient({ token: '', region: 'app' }), SiError);
  assert.throws(() => createClient({ token: undefined, region: 'app' }), SiError);
});

test('responses over the size cap are rejected (declared and streamed)', async () => {
  const declared = make(async () => jsonResponse('[]', { headers: { 'content-length': '999999999' } }), { maxBytes: 1024 });
  await assert.rejects(declared.get('/api/v2/users/me'), /size limit/);
  const streamed = make(async () => new Response(JSON.stringify({ blob: 'x'.repeat(5000) })), { maxBytes: 1024 });
  await assert.rejects(streamed.get('/api/v2/users/me'), /size limit/);
});

test('timeouts surface a clean error', async () => {
  const client = make(
    (url, init) =>
      new Promise((_, reject) => {
        const keepAlive = setTimeout(() => reject(new Error('mock never aborted')), 5_000);
        init.signal.addEventListener('abort', () => {
          clearTimeout(keepAlive);
          reject(init.signal.reason);
        });
      }),
    { timeoutMs: 20 },
  );
  await assert.rejects(client.get('/api/v2/users/me'), /timed out/);
});

test('error responses never include the body, and token is redacted from network errors', async () => {
  const leaky = make(async () => jsonResponse({ echo: `Authorization: Bearer ${TOKEN}`, feedback: 'private text' }, { status: 500 }));
  await assert.rejects(leaky.get('/api/v2/users/me'), (e) => {
    assert.equal(e.message, 'Small Improvements API returned HTTP 500.');
    return true;
  });
  const throwing = make(async () => {
    throw new TypeError(`connect failed with header Bearer ${TOKEN} and raw ${TOKEN}`);
  });
  await assert.rejects(throwing.get('/api/v2/users/me'), (e) => {
    assert.ok(!e.message.includes(TOKEN));
    assert.match(e.message, /\[REDACTED\]/);
    return true;
  });
});

test('redirects are treated as failures', async () => {
  const client = make(async (url, init) => {
    assert.equal(init.redirect, 'error');
    throw new TypeError('fetch failed: unexpected redirect');
  });
  await assert.rejects(client.get('/api/v2/users/me'), /failed/);
});
