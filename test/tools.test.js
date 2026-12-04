import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '../server/client.js';
import { createTools, runTool, toPlainText, sanitise } from '../server/tools.js';
import { TOKEN, ME, FEEDBACK_LIST, FEEDBACK_DETAIL, REVIEWS, jsonResponse, mockFetch } from './helpers.js';

function setup(routes) {
  const fetchFn = mockFetch(routes);
  const client = createClient({ token: TOKEN, region: 'app', fetchFn });
  const tools = createTools(client);
  const call = async (name, args) => {
    const res = await runTool(tools, name, args, client.redact);
    return { res, text: res.content[0].text, data: res.isError ? null : JSON.parse(res.content[0].text) };
  };
  return { fetchFn, call };
}

const ALL_ROUTES = {
  '/api/v2/users/me': ME,
  '/api/v2/unified-feedback/your': FEEDBACK_LIST,
  '/api/v2/unified-feedback/you-provided': [],
  '/api/v2/unified-feedback/details/fb-old': FEEDBACK_DETAIL,
  '/api/v2/unified-feedback/details-you-provided/fb-old': [FEEDBACK_DETAIL],
  '/api/v2/praise': [{ id: 'p1', title: 'Thanks', message: '<p>Nice</p>', date: 1767225600000, author: { name: 'A' }, recipients: [{ name: 'Test User' }], anonymous: false }],
  '/api/v2/review/yourReviews': REVIEWS,
  '/api/v2/review/rev-1': { id: 'rev-1', answers: [{ text: '<p>Did <b>well</b></p>' }], accessToken: 'SHOULD_GO', nested: { helpscoutSignature: 'x' } },
};

test('whoami returns only allowlisted fields', async () => {
  const { data } = await setup(ALL_ROUTES).call('whoami', {});
  assert.deepEqual(Object.keys(data).sort(), ['department', 'email', 'id', 'managerId', 'name', 'role']);
});

test('list_feedback merges, sorts newest first, filters by date and pages locally', async () => {
  const { call } = setup(ALL_ROUTES);
  const all = (await call('list_feedback', { direction: 'both', limit: 1, offset: 0 })).data;
  assert.equal(all.total, 2);
  assert.equal(all.items[0].id, 'fb-new');
  assert.equal(all.nextOffset, 1);
  const ranged = (await call('list_feedback', { direction: 'received', startDate: '2025-01-01', endDate: '2025-12-31', limit: 25, offset: 0 })).data;
  assert.deepEqual(ranged.items.map((f) => f.id), ['fb-old']);
});

test('get_feedback expands questions into plain-text answers for both directions', async () => {
  const { call } = setup(ALL_ROUTES);
  for (const direction of ['received', 'given']) {
    const { data } = await call('get_feedback', { id: 'fb-old', direction });
    assert.equal(data.sections[0].heading, 'Strengths');
    assert.equal(data.sections[0].questions[0].question, 'What went well?');
    assert.deepEqual(data.sections[0].questions[0].answers[0], { reviewer: 'Reviewer B', text: 'Great & clear\nwork' });
  }
});

test('list_praise sends the caller ID and paging params', async () => {
  const { call, fetchFn } = setup(ALL_ROUTES);
  const { data } = await call('list_praise', { direction: 'given', limit: 10, offset: 20 });
  const praiseCall = fetchFn.calls.find((c) => c.url.pathname === '/api/v2/praise');
  assert.equal(praiseCall.url.searchParams.get('authorId'), ME.id);
  assert.equal(praiseCall.url.searchParams.get('offset'), '20');
  assert.equal(data.items[0].message, 'Nice');
});

test('list_quarterly_conversations default matches "quarter" or Q1-Q4, newest first', async () => {
  const { call } = setup(ALL_ROUTES);
  const q = (await call('list_quarterly_conversations', {})).data;
  assert.deepEqual(q.cycles.map((c) => c.cycleId), ['cyc-q4', 'cyc-q3']);
  assert.equal(q.cycles[1].reviews[0].id, 'rev-1');
});

test('list_quarterly_conversations custom and empty filters', async () => {
  const { call } = setup(ALL_ROUTES);
  const handover = (await call('list_quarterly_conversations', { cycleNameFilter: 'handover' })).data;
  assert.deepEqual(handover.cycles.map((c) => c.cycleId), ['cyc-handover']);
  const all = (await call('list_quarterly_conversations', { cycleNameFilter: '' })).data;
  assert.equal(all.count, 4);
  assert.equal(all.cycles[0].cycleId, 'cyc-q4');
});

test('get_quarterly_conversation strips HTML and credential-like keys', async () => {
  const { data } = await setup(ALL_ROUTES).call('get_quarterly_conversation', { id: 'rev-1' });
  assert.equal(data.answers[0].text, 'Did well');
  assert.equal(data.accessToken, undefined);
  assert.deepEqual(data.nested, {});
});

test('token never appears in any tool output, success or error', async () => {
  const echo = { user: `Bearer ${TOKEN}`, raw: TOKEN };
  const leakyRoutes = {
    '/api/v2/users/me': { ...ME, name: TOKEN },
    '/api/v2/unified-feedback/your': [{ ...FEEDBACK_LIST[0], topic: { title: `Bearer ${TOKEN}` } }],
    '/api/v2/unified-feedback/you-provided': () => jsonResponse(echo, { status: 500 }),
    '/api/v2/unified-feedback/details/fb-old': () => jsonResponse(echo, { status: 401 }),
    '/api/v2/praise': () => {
      throw new TypeError(`socket hang up Authorization: Bearer ${TOKEN}`);
    },
    '/api/v2/review/yourReviews': () => jsonResponse('not json ' + TOKEN),
    '/api/v2/review/rev-1': { leaked: TOKEN },
  };
  const { call } = setup(leakyRoutes);
  const stderr = [];
  const origErr = console.error;
  const origLog = console.log;
  console.error = (...a) => stderr.push(a.join(' '));
  console.log = (...a) => stderr.push(a.join(' '));
  try {
    const outputs = [
      await call('whoami', {}),
      await call('list_feedback', { direction: 'received', limit: 25, offset: 0 }),
      await call('list_feedback', { direction: 'given', limit: 25, offset: 0 }),
      await call('get_feedback', { id: 'fb-old', direction: 'received' }),
      await call('get_feedback', { id: '../users', direction: 'received' }),
      await call('list_praise', { direction: 'received', limit: 25, offset: 0 }),
      await call('list_quarterly_conversations', { cycleNameFilter: '' }),
      await call('get_quarterly_conversation', { id: 'rev-1' }),
    ];
    for (const { text } of outputs) assert.ok(!text.includes(TOKEN), text);
    assert.ok(outputs.some((o) => o.res.isError));
    assert.ok(outputs.some((o) => o.text.includes('[REDACTED]')));
  } finally {
    console.error = origErr;
    console.log = origLog;
  }
  assert.ok(stderr.every((line) => !line.includes(TOKEN)));
});

test('toPlainText and sanitise helpers', () => {
  assert.equal(toPlainText('<ul><li>a</li><li>b</li></ul>'), '- a\n- b');
  assert.equal(toPlainText('&#39;x&#x27;'), "'x'");
  assert.deepEqual(sanitise({ password: 1, ok: [{ apiKey: 2, v: 3 }] }), { ok: [{ v: 3 }] });
});
