import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API = "https://generativelanguage.googleapis.com/v1beta";
const ENV_FILE = new URL(".env", import.meta.url);

// Read on every call, so editing .env takes effect without a restart.
function config() {
  let file = {};
  try {
    file = parseEnv(readFileSync(ENV_FILE, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const key = file.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not set. Get a key at https://aistudio.google.com/apikey and add it to the .env file next to server.js.",
    );
  }
  return { key, model: file.GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-flash-latest" };
}

async function call(path, key, body) {
  const res = await fetch(`${API}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(300_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini API error ${res.status}: ${data.error?.message ?? res.statusText}`);
  return data;
}

const text = (t) => ({ content: [{ type: "text", text: t }] });
const server = new McpServer({ name: "gemini", version: "1.0.0" });

server.registerTool(
  "ask_gemini",
  {
    description:
      "Send a prompt to Google Gemini and return its answer. Gemini sees only what is in the prompt, so include all needed context.",
    inputSchema: {
      prompt: z.string().min(1).describe("The full prompt"),
      system: z.string().optional().describe("Optional system instruction"),
      model: z.string().optional().describe("Optional model ID, from list_gemini_models"),
      google_search: z.boolean().optional().describe("Let Gemini ground its answer with Google Search"),
    },
  },
  async ({ prompt, system, model, google_search }) => {
    const cfg = config();
    const id = (model || cfg.model).replace(/^models\//, "");
    const data = await call(`models/${encodeURIComponent(id)}:generateContent`, cfg.key, {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      ...(system && { systemInstruction: { parts: [{ text: system }] } }),
      ...(google_search && { tools: [{ google_search: {} }] }),
    });
    const candidate = data.candidates?.[0];
    const answer = (candidate?.content?.parts ?? [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("");
    const reason = candidate?.finishReason ?? data.promptFeedback?.blockReason ?? "unknown";
    if (!answer) throw new Error(`Gemini returned no text (reason: ${reason}).`);
    const sources = (candidate.groundingMetadata?.groundingChunks ?? [])
      .filter((c) => c.web?.uri)
      .map((c) => `- ${c.web.title ?? "source"}: ${c.web.uri}`);
    return text(
      answer +
        (reason !== "STOP" ? `\n\n[Answer may be incomplete: ${reason}]` : "") +
        (sources.length ? `\n\nSources:\n${sources.join("\n")}` : ""),
    );
  },
);

server.registerTool(
  "list_gemini_models",
  { description: "List the Gemini models this API key can use for text generation.", inputSchema: {} },
  async () => {
    const data = await call("models?pageSize=1000", config().key);
    return text(
      (data.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m) => `${m.name.replace(/^models\//, "")} - ${m.displayName ?? ""}`)
        .join("\n") || "No models found.",
    );
  },
);

await server.connect(new StdioServerTransport());
