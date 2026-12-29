# Gemini MCP for Claude

A small MCP server that lets Claude ask Google Gemini. It works with Claude Code and the Claude desktop app, and calls the Gemini API directly with your own key.

## Tools

| Tool | What it does |
|---|---|
| `ask_gemini` | Sends a prompt to Gemini. Optional: `system`, `model`, `google_search` |
| `list_gemini_models` | Lists the Gemini models your key can use |

## Requirements

- [Node.js](https://nodejs.org) 20.12 or newer
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

## Claude Code

From this folder:

```bash
npm install
cp .env.example .env
claude mcp add gemini -s user -- node "$PWD/server.js"
```

Add your key to `.env`, start a new chat, and try "Ask Gemini to say hello."

## Claude desktop app

Build the extension:

```bash
npm install
npm run pack
```

Open the generated `gemini.mcpb` with Claude, click Install, and enter your key. The website and phone app can't run local extensions.

## Configuration

| Variable | Required | Default |
|---|---|---|
| `GEMINI_API_KEY` | Yes | |
| `GEMINI_MODEL` | No | `gemini-flash-latest` |

Never commit `.env`. Prompts sent to Gemini go to Google and count against your quota or billing.
