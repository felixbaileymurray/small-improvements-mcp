# Small Improvements (read-only) for Claude Desktop

This Claude Desktop Extension (`.mcpb`) reads your own Small Improvements feedback, praise and Quarterly Conversations through a personal access token. It sends GET requests only, and only to six fixed API paths on one of two hosts.

## Install

1. Build the bundle (see below) or use an existing `small-improvements.mcpb`.
2. Open it with Claude Desktop, or drag it onto Settings > Extensions.
3. Enter:
   - **API token**: create it in Small Improvements under Profile > Manage > API Access Tokens. Claude Desktop stores it as a sensitive value.
   - **Region**: `app` for app.small-improvements.com (default) or `eu` for eu.small-improvements.com. Anything else stops the server at startup.

## Tools

| Tool | API call (GET) | Notes |
|---|---|---|
| `whoami` | `/api/v2/users/me` | Returns id, name, email, role, department and managerId only. The raw response also contains Firebase and Intercom fields, which are dropped. |
| `list_feedback` | `/api/v2/unified-feedback/your`, `/api/v2/unified-feedback/you-provided` | The API has no filters or paging here. Date filters (creation date) and `limit`/`offset` run locally. |
| `get_feedback` | `/api/v2/unified-feedback/details/{id}` (received), `/api/v2/unified-feedback/details-you-provided/{id}` (given) | Returns questions grouped under headings, with written answers converted to plain text. |
| `list_praise` | `/api/v2/praise?recipientId\|authorId&startDate&endDate&limit&offset` | API-side paging. Hides the author when the praise is anonymous. |
| `list_quarterly_conversations` | `/api/v2/review/yourReviews` | Quarterly Conversations are review cycles. Filters on cycle name (default `quarter`; pass `""` for all). Returns structure and status only. |
| `get_quarterly_conversation` | `/api/v2/review/{id}` | Experimental. Raw response, with HTML converted to text and credential-like keys removed. |

## Security controls

- The HTTP client sends GET only. Other methods throw before any network call.
- Paths must match an explicit regex allowlist. IDs must match `[A-Za-z0-9_*-]{1,64}`. Paths containing traversal, `%`, `?`, `#` or `//` are rejected. Query parameters are allowlisted per path.
- HTTPS to `app.small-improvements.com` or `eu.small-improvements.com` only. `redirect: "error"`, a 15-second timeout and a 5 MB response cap apply to every request.
- The token is read from `SI_API_TOKEN` once and then deleted from `process.env`. It is never written to disk or logs. All tool output and error text runs through redaction of the token value and any `Bearer …` string.
- API error bodies are never included in errors. Feedback content is never logged. The only log line is a startup message naming the host.

## Develop

Requires Node 20 or later. There are no dev dependencies; tests use `node:test` with a mocked `fetch`.

```bash
npm install
```

```bash
npm test
```

## Keeping tokens out of git

- Never put a real token in code, tests, docs or a copied `claude_desktop_config.json`. Claude Desktop keeps it in the OS keychain.
- Turn on the gitleaks pre-commit hook after cloning:

```bash
brew install gitleaks
```

```bash
git config core.hooksPath .githooks
```

- CI runs gitleaks across the full history on every push and pull request, and GitHub push protection is enabled on the repository.

## Pack

```bash
npm run pack
```

This runs `npm ci --omit=dev` and then `npx @anthropic-ai/mcpb pack`. `.mcpbignore` keeps tests and `.env` files out of the bundle. `node_modules` is excluded from git but included in the bundle.

## Unverified

- [EVIDENCE NEEDED: authenticated response from `eu.small-improvements.com` confirming the same `/api/v2` paths. Unauthenticated probes return 401 for every path, so they prove nothing.]
- [EVIDENCE NEEDED: `/api/v2/review/{id}` response shape. The vendor spec defines `ReviewDto` as an empty object, and no sample exists. The tool passes the response through sanitised.]
- [EVIDENCE NEEDED: date format for `/api/v2/praise` `startDate`/`endDate`. `yyyy-MM-dd` is assumed from prior usage; the spec states no format.]
- [EVIDENCE NEEDED: whether your organisation names Quarterly Conversation cycles with "quarter". Adjust `cycleNameFilter` if not.]
- Response shapes for the feedback, praise and review list endpoints come from sample responses, because the vendor spec defines them as empty objects.
- The Node version that Claude Desktop bundles is not published. The code targets Node 20 APIs.
