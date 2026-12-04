# Small Improvements for Claude Desktop

This extension gives Claude Desktop read-only access to your Small Improvements data.

It can read:

- Your profile.
- Feedback that you received or gave, with the written answers.
- Praise that you received or gave.
- Your Quarterly Conversations (review cycles).

It cannot change data in Small Improvements.

## Get an API token

1. In Small Improvements, go to **Profile > Manage > API Access Tokens**.
2. Create a token.
3. Keep the token. You use it in the install procedure.

Treat the token as a password. Do not put it in chat, email or shared files.

## Install

1. Download `small-improvements.mcpb` from the [latest release](https://github.com/felixbaileymurray/small-improvements-mcp/releases/latest).
2. Open the file. Claude Desktop shows the install page.
3. Click **Install**.
4. Paste your token into **API token**.
5. Keep **Region** as `app`. Use `eu` only if your company uses `eu.small-improvements.com`.
6. Make sure that the extension is on.

You do not have to install other software.

## Use

Ask Claude in plain language. Examples:

- "Who am I in Small Improvements?"
- "List the feedback I received this year."
- "Show the answers in feedback item <ID>."
- "Summarise the praise I received since January."
- "List my Quarterly Conversations."

| Tool | Function |
|---|---|
| `whoami` | Shows your name, email, role and manager ID. |
| `list_feedback` | Lists feedback that you received or gave. You can filter by date. |
| `get_feedback` | Shows one feedback item with its questions and answers. |
| `list_praise` | Lists praise that you received or gave. You can filter by date. |
| `list_quarterly_conversations` | Lists review cycles that have "quarter" or Q1 to Q4 in the name, newest first. You can set a different name filter. |
| `get_quarterly_conversation` | Shows the structure of one review: dates, people, timeline and question order. |

## Security

**Your token**

- You enter the token in the Claude Desktop extension settings. Claude Desktop keeps it as a sensitive value.
- Claude Desktop gives the token to the extension when the extension starts. The extension removes it from its environment after it reads it.
- The AI model does not see the token. The token is not in prompts, tool calls or tool results.
- The extension removes the token from all tool results and error messages. It does not write the token to disk or logs.

**The extension can only read**

- The extension sends only GET requests. It refuses all other methods.
- The extension calls only six fixed API paths. It refuses all other paths and query parameters.
- The extension connects only to `app.small-improvements.com` or `eu.small-improvements.com`, with HTTPS.
- The extension refuses redirects. It stops a request after 15 seconds or 5 MB.
- The extension does not log feedback text.

**Supported apps**

- Use this extension only in Claude Desktop.
- Do not configure it in coding tools or other tools that can run commands on your computer. Those tools can read files and secrets that your user account can read.

**If your token is exposed**

1. Delete the token in Small Improvements.
2. Create a new token.
3. Paste the new token into the extension settings.

## Limits

- The API does not give the answer text of reviews. The Quarterly Conversation tools show structure and status only.
- `list_feedback` gets all feedback from the API and then filters it. Large accounts can be slow.
- The `eu` region is not tested.

## Develop

```bash
npm install && npm test
```

To build `small-improvements.mcpb`:

```bash
npm run pack
```

The repository blocks secrets with a gitleaks pre-commit hook, a CI scan and GitHub push protection. To turn on the hook after you clone, run `git config core.hooksPath .githooks`.
