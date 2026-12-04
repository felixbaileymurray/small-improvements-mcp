export const TOKEN = 'si_pat_TESTTOKEN_7f3c9a1b2d4e';

export function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export function mockFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: new URL(url), init });
    const u = new URL(url);
    const handler = routes[u.pathname];
    if (!handler) return jsonResponse({ error: 'no route' }, { status: 404 });
    return typeof handler === 'function' ? handler(u, init) : jsonResponse(handler);
  };
  fn.calls = calls;
  return fn;
}

export const ME = {
  id: 'user-me-1',
  name: 'Test User',
  email: 'test.user@example.com',
  role: 'Engineer',
  department: null,
  managerId: 'mgr-1',
  firebaseConfig: { apiKey: 'FIREBASE_SECRET' },
  intercomSignature: 'INTERCOM_SECRET',
};

export const FEEDBACK_LIST = [
  {
    id: 'fb-old',
    type: 'CYCLE',
    status: 'CYCLE_ENDED',
    createdAt: '2025-01-10T10:00:00.000Z',
    topic: { title: 'Annual 360' },
    requester: { id: 'u2', name: 'Requester A' },
    reviewees: [{ id: 'user-me-1', name: 'Test User' }],
    reviewers: [{ id: 'u3', name: 'Reviewer B' }],
  },
  {
    id: 'fb-new',
    type: 'ANYTIME',
    status: 'REQUESTED',
    createdAt: '2026-03-01T10:00:00.000Z',
    topic: { title: 'Project feedback' },
    reviewees: [{ id: 'user-me-1', name: 'Test User' }],
    reviewers: [],
  },
];

export const FEEDBACK_DETAIL = {
  ...FEEDBACK_LIST[0],
  questionsWithAnswers: [
    { id: 'h1', type: 'Heading', title: 'Strengths', answers: [] },
    {
      id: 'q1',
      type: 'Question',
      title: '<p>What went well?</p>',
      answers: [{ id: 'a1', reviewer: { name: 'Reviewer B' }, text: '<!--MARKUP_VERSION:v3--><p>Great &amp; clear<br>work</p>' }],
    },
  ],
};

export const REVIEWS = [
  {
    id: 'rc1',
    cycle: { id: 'cyc-q3', name: 'Q3 2026 Quarterly Conversation', underReviewFrom: '2026-07-01', underReviewTo: '2026-09-30' },
    reviews: [{ id: 'rev-1', role: 'REVIEWEE', isComplete: true, contributingReviewers: [{ name: 'Manager M' }], assessments: [{ type: 'SELF_ASSESSMENT', status: 'SIGNED', author: { name: 'Test User' } }] }],
  },
  {
    id: 'rc2',
    cycle: { id: 'cyc-annual', name: '2025 Performance Review', underReviewFrom: '2025-01-01', underReviewTo: '2025-12-31' },
    reviews: [],
  },
  {
    id: 'rc3',
    cycle: { id: 'cyc-q4', name: 'Q4 2026 Performance Conversation', underReviewFrom: '2026-10-01', underReviewTo: '2026-12-31' },
    reviews: [],
  },
  {
    id: 'rc4',
    cycle: { id: 'cyc-handover', name: 'Handover Conversation  ', underReviewFrom: '2026-02-01', underReviewTo: '2026-02-28' },
    reviews: [],
  },
];
