import { z } from 'zod';
import { ID_PATTERN, SiError } from './client.js';

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };

export function toPlainText(html) {
  if (typeof html !== 'string' || html === '') return '';
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|ul|ol|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function toIso(value) {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const name = (u) => (u && typeof u.name === 'string' ? u.name : null);
const names = (list) => (Array.isArray(list) ? list.map(name).filter(Boolean) : []);

export function mapUser(me) {
  return {
    id: me?.id ?? null,
    name: me?.name ?? null,
    email: me?.email ?? null,
    role: me?.role ?? null,
    department: typeof me?.department === 'string' ? me.department : null,
    managerId: me?.managerId ?? null,
  };
}

export function mapFeedbackSummary(f, direction) {
  return {
    id: f?.id ?? null,
    direction,
    topic: f?.topic?.title ?? null,
    type: f?.type ?? null,
    status: f?.status ?? null,
    createdAt: toIso(f?.createdAt),
    deadline: toIso(f?.deadline),
    requester: name(f?.requester),
    reviewees: names(f?.reviewees),
    reviewers: names(f?.reviewers),
  };
}

export function mapFeedbackDetail(raw, direction) {
  const d = Array.isArray(raw) ? raw[0] : raw;
  if (!d || typeof d !== 'object') throw new SiError('Feedback not found.');
  const sections = [];
  let current = { heading: null, questions: [] };
  for (const item of Array.isArray(d.questionsWithAnswers) ? d.questionsWithAnswers : []) {
    if (item?.type === 'Heading') {
      if (current.heading !== null || current.questions.length) sections.push(current);
      current = { heading: toPlainText(item.title || item.description) || null, questions: [] };
    } else if (item?.type === 'Question') {
      current.questions.push({
        question: toPlainText(item.title || item.description),
        answers: (Array.isArray(item.answers) ? item.answers : []).map((a) => ({
          reviewer: name(a?.reviewer),
          text: toPlainText(a?.text),
        })),
      });
    }
  }
  if (current.heading !== null || current.questions.length) sections.push(current);
  return { ...mapFeedbackSummary(d, direction), sections };
}

export function mapPraise(p) {
  return {
    id: p?.id ?? null,
    title: toPlainText(p?.title),
    message: toPlainText(p?.message),
    date: toIso(p?.date),
    author: p?.anonymous ? null : name(p?.author),
    recipients: names(p?.recipients),
    badge: p?.badge?.name ?? null,
    anonymous: Boolean(p?.anonymous),
  };
}

export function mapReviewCycle(entry) {
  return {
    cycleId: entry?.cycle?.id ?? null,
    cycleName: entry?.cycle?.name ?? null,
    underReviewFrom: toIso(entry?.cycle?.underReviewFrom),
    underReviewTo: toIso(entry?.cycle?.underReviewTo),
    reviews: (Array.isArray(entry?.reviews) ? entry.reviews : []).map((r) => ({
      id: r?.id ?? null,
      role: r?.role ?? null,
      isComplete: Boolean(r?.isComplete),
      contributingReviewers: names(r?.contributingReviewers),
      assessments: (Array.isArray(r?.assessments) ? r.assessments : []).map((a) => ({
        type: a?.type ?? null,
        status: a?.status ?? null,
        author: name(a?.author),
        sharedDate: toIso(a?.sharedDate),
        signDate: toIso(a?.signDate),
      })),
    })),
  };
}

const SENSITIVE_KEY = /token|secret|password|signature|firebase|intercom|helpscout|credential|apikey|api_key/i;
const MAX_DEPTH = 12;

export function sanitise(value, depth = 0) {
  if (depth > MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.map((v) => sanitise(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(k)) continue;
      out[k] = sanitise(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string' && /<[a-z!/][^>]*>/i.test(value)) return toPlainText(value);
  return value;
}

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use yyyy-MM-dd');
const idSchema = z.string().regex(ID_PATTERN, 'Invalid ID');

function inRange(iso, startDate, endDate) {
  if (!iso) return !startDate && !endDate;
  const t = Date.parse(iso);
  if (startDate && t < Date.parse(`${startDate}T00:00:00Z`)) return false;
  if (endDate && t > Date.parse(`${endDate}T23:59:59.999Z`)) return false;
  return true;
}

function page(items, offset, limit) {
  const slice = items.slice(offset, offset + limit);
  const next = offset + slice.length;
  return { total: items.length, offset, limit, nextOffset: next < items.length ? next : null, items: slice };
}

const DEFAULT_CYCLE_PATTERN = /quarter|\bQ[1-4]\b/i;

const FEEDBACK_PATHS = {
  received: { list: '/api/v2/unified-feedback/your', detail: (id) => `/api/v2/unified-feedback/details/${id}` },
  given: { list: '/api/v2/unified-feedback/you-provided', detail: (id) => `/api/v2/unified-feedback/details-you-provided/${id}` },
};

export function createTools(client) {
  let myId = null;
  const getMe = async () => mapUser(await client.get('/api/v2/users/me'));
  const getMyId = async () => {
    if (!myId) {
      myId = (await getMe()).id;
      if (!myId) throw new SiError('Could not determine your user ID.');
    }
    return myId;
  };

  return {
    whoami: {
      description: 'Get the authenticated Small Improvements user (id, name, email, role, department, managerId).',
      inputSchema: {},
      handler: async () => getMe(),
    },

    list_feedback: {
      description:
        '360 and anytime feedback you received or gave (summaries, no answer text). Newest first. Dates filter on creation date (yyyy-MM-dd). The API returns the full list, so paging is local.',
      inputSchema: {
        direction: z.enum(['received', 'given', 'both']).default('both'),
        startDate: dateSchema.optional(),
        endDate: dateSchema.optional(),
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
      },
      handler: async ({ direction = 'both', startDate, endDate, limit = 25, offset = 0 }) => {
        const dirs = direction === 'both' ? ['received', 'given'] : [direction];
        const all = [];
        for (const dir of dirs) {
          const list = await client.get(FEEDBACK_PATHS[dir].list);
          if (!Array.isArray(list)) throw new SiError('Unexpected response shape for feedback list.');
          for (const f of list) all.push(mapFeedbackSummary(f, dir));
        }
        const filtered = all
          .filter((f) => inRange(f.createdAt, startDate, endDate))
          .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
        return page(filtered, offset, limit);
      },
    },

    get_feedback: {
      description: 'One feedback item with its questions and written answers as plain text. direction must match how list_feedback returned it.',
      inputSchema: { id: idSchema, direction: z.enum(['received', 'given']) },
      handler: async ({ id, direction }) => mapFeedbackDetail(await client.get(FEEDBACK_PATHS[direction].detail(id)), direction),
    },

    list_praise: {
      description: 'Praise you received or gave, optionally within a date range (yyyy-MM-dd). Paged by the API.',
      inputSchema: {
        direction: z.enum(['received', 'given']),
        startDate: dateSchema.optional(),
        endDate: dateSchema.optional(),
        limit: z.number().int().min(1).max(50).default(25),
        offset: z.number().int().min(0).default(0),
      },
      handler: async ({ direction, startDate, endDate, limit = 25, offset = 0 }) => {
        const key = direction === 'received' ? 'recipientId' : 'authorId';
        const list = await client.get('/api/v2/praise', { [key]: await getMyId(), startDate, endDate, limit, offset });
        if (!Array.isArray(list)) throw new SiError('Unexpected response shape for praise list.');
        return { offset, limit, nextOffset: list.length === limit ? offset + limit : null, items: list.map(mapPraise) };
      },
    },

    list_quarterly_conversations: {
      description:
        'Your Quarterly Conversations (review cycles), newest first. By default, lists cycles whose name contains "quarter" or Q1-Q4 (for example "Q3 2026 Performance Conversation"). Set cycleNameFilter to match a different name (case-insensitive substring), or to "" to list all review cycles. Returns structure only: cycle, dates, roles, reviewers, assessment status. The API does not return answer text.',
      inputSchema: { cycleNameFilter: z.string().max(100).optional() },
      handler: async ({ cycleNameFilter } = {}) => {
        const list = await client.get('/api/v2/review/yourReviews');
        if (!Array.isArray(list)) throw new SiError('Unexpected response shape for review list.');
        const needle = cycleNameFilter?.trim().toLowerCase();
        const matches =
          needle === undefined ? (n) => DEFAULT_CYCLE_PATTERN.test(n) : needle === '' ? () => true : (n) => n.toLowerCase().includes(needle);
        const cycles = list
          .map(mapReviewCycle)
          .filter((c) => matches(c.cycleName ?? ''))
          .sort((a, b) => (b.underReviewTo ?? b.underReviewFrom ?? '').localeCompare(a.underReviewTo ?? a.underReviewFrom ?? ''));
        return { filter: needle === undefined ? 'default (quarter or Q1-Q4)' : needle || 'all', count: cycles.length, cycles };
      },
    },

    get_quarterly_conversation: {
      description:
        'One review by review ID from list_quarterly_conversations. Returns its structure: cycle, dates, people, timeline, question order and permissions. The API does not return answer text. HTML is converted to text and credential-like fields are removed.',
      inputSchema: { id: idSchema },
      handler: async ({ id }) => sanitise(await client.get(`/api/v2/review/${id}`)),
    },
  };
}

export async function runTool(tools, name, args, redact) {
  try {
    const data = await tools[name].handler(args ?? {});
    return { content: [{ type: 'text', text: redact(JSON.stringify(data, null, 2)) }] };
  } catch (err) {
    const message = err instanceof SiError ? err.message : 'Unexpected error while calling Small Improvements.';
    return { isError: true, content: [{ type: 'text', text: redact(message) }] };
  }
}
