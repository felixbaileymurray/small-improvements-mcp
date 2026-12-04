# Small Improvements MCP server

This MCP server gives AI tools read-only access to your Small Improvements data.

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

Treat the token as a password. Do not put it in chat, code or shared files.

## Install in Claude Desktop

1. Download `small-improvements.mcpb` from the [latest release](https://github.com/felixbaileymurray/small-improvements-mcp/releases/latest).
2. Open the file. Claude Desktop shows the install page.
3. Click **Install**.
4. Paste your token into **API token**.
5. Keep **Region** as `app`. Use `eu` only if your company uses `eu.small-improvements.com`.
6. Make sure that the extension is on.

Claude Desktop contains Node.js. You do not have to install it.

## Install in other AI tools

Tested: Claude Desktop only. The other tools use standard MCP configuration but are not tested.

### 1. Get the server

You must have Node.js 20 or later and git.

```bash
git clone https://github.com/felixbaileymurray/small-improvements-mcp.git ~/small-improvements-mcp
```

```bash
cd ~/small-improvements-mcp && npm ci --omit=dev
```

In the steps that follow, replace `/Users/YOU` with your home folder. To find it, run `echo $HOME`.

### 2. Store the token (macOS)

Run this command. Paste the token when the command asks for the password.

```bash
security add-generic-password -s small-improvements-mcp -a "$USER" -w
```

The token is now in your macOS Keychain. The configurations below contain no secret.

On Windows or Linux: do not set `SI_TOKEN_SOURCE`. Set `SI_API_TOKEN` to your token in the `env` block. The token is then in a plain-text file. Protect that file.

### 3. Add the server to your tool

**Claude Code**

```bash
claude mcp add --scope user --env SI_TOKEN_SOURCE=keychain --env SI_REGION=app small-improvements -- node /Users/YOU/small-improvements-mcp/server/index.js
```

**VS Code (GitHub Copilot)**: add to `~/.copilot/mcp-config.json`.

```json
{
  "mcpServers": {
    "small-improvements": {
      "type": "stdio",
      "command": "node",
      "args": ["/Users/YOU/small-improvements-mcp/server/index.js"],
      "env": { "SI_TOKEN_SOURCE": "keychain", "SI_REGION": "app" },
      "tools": ["*"]
    }
  }
}
```

**Cursor**: add to `~/.cursor/mcp.json`.

**Gemini CLI**: add to `~/.gemini/settings.json`.

```json
{
  "mcpServers": {
    "small-improvements": {
      "command": "node",
      "args": ["/Users/YOU/small-improvements-mcp/server/index.js"],
      "env": { "SI_TOKEN_SOURCE": "keychain", "SI_REGION": "app" }
    }
  }
}
```

**OpenAI Codex CLI**: add to `~/.codex/config.toml`.

```toml
[mcp_servers.small-improvements]
command = "node"
args = ["/Users/YOU/small-improvements-mcp/server/index.js"]
env = { SI_TOKEN_SOURCE = "keychain", SI_REGION = "app" }
```

Restart the tool after you change its configuration.

## Use

Ask the AI tool in plain language. Examples:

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

**Token storage**

- Claude Desktop: you enter the token during the extension setup. Claude Desktop keeps it as a sensitive value and gives it to the server when the server starts.
- Other tools on macOS: the server reads the token from your Keychain when it starts. Configuration files contain no secret.
- The server removes the token from its environment after it reads it.

**The AI model does not see the token**

- The token goes only to the server process. It is not in prompts, tool calls or tool results.
- The server removes the token from all tool results and error messages.
- The server does not write the token to disk or logs.

**The server can only read**

- The server sends only GET requests. It refuses all other methods.
- The server calls only six fixed API paths. It refuses all other paths and query parameters.
- The server connects only to `app.small-improvements.com` or `eu.small-improvements.com`, with HTTPS.
- The server refuses redirects. It stops a request after 15 seconds or 5 MB.
- The server does not log feedback text.

**Your responsibility**

- Some AI tools can run shell commands. With your approval, such a tool can read anything that your user account can read, including your Keychain. Read each command before you approve it.
- The token has the same read access as your Small Improvements account.
- If you think that the token is exposed, delete it in Small Improvements. Then create a new token.

## Limits

- The API does not give the answer text of reviews. The Quarterly Conversation tools show structure and status only.
- `list_feedback` gets all feedback from the API and then filters it. Large accounts can be slow.
- The `eu` region is not tested.

## Develop

```bash
npm install && npm test
```

To build the Claude Desktop file:

```bash
npm run pack
```

The repository blocks secrets with a gitleaks pre-commit hook, a CI scan and GitHub push protection. To turn on the hook after you clone, run `git config core.hooksPath .githooks`.
