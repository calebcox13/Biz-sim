// Talks to whichever AI is connected. Two dialects cover almost everything:
// Claude (official SDK), and the OpenAI-style chat API that OpenAI, Grok,
// Gemini, OpenClaw/Clawdbot, Ollama, LM Studio and most bots understand.
import Anthropic from "@anthropic-ai/sdk";

export const PROVIDERS = {
  claude: { label: "Claude", model: "claude-opus-5-6", needsKey: true, keyUrl: "https://platform.claude.com/settings/keys" },
  grokbot: { label: "Grok Bot (webhook)", baseUrl: "", needsKey: true, tools: false, oneWay: true },
  openai: { label: "OpenAI (ChatGPT)", baseUrl: "https://api.openai.com/v1", needsKey: true, keyUrl: "https://platform.openai.com/api-keys" },
  grok: { label: "Grok (chats inside HQ)", baseUrl: "https://api.x.ai/v1", model: "grok-4.7", needsKey: true, keyUrl: "https://console.x.ai" },
  gemini: { label: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", needsKey: true, keyUrl: "https://aistudio.google.com/apikey" },
  openclaw: { label: "OpenClaw / Clawdbot", baseUrl: "http://127.0.0.1:18789/v1", model: "openclaw/default", needsKey: true, tools: false },
  ollama: { label: "Ollama (on this computer)", baseUrl: "http://127.0.0.1:11434/v1", needsKey: false },
  custom: { label: "Something else", baseUrl: "", needsKey: false },
};

const MAX_ROUNDS = 12;
const REFUSAL_FALLBACK = new Set(["claude-opus-5-6", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-6", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-fable-5"]);

export function isConnected(c) {
  const p = PROVIDERS[c.provider];
  return Boolean(p && (c.model || p.oneWay) && (c.provider === "claude" || c.baseUrl) && (c.key || !p.needsKey));
}

/** Runs one full turn, tools included. `messages` is plain {role, content: string}. Returns the spoken text. */
export function converse(options) {
  if (!isConnected(options.connection)) throw new Error("Not connected yet. Open Settings to connect it.");
  if (options.connection.provider === "grokbot") return viaWebhook(options);
  return options.connection.provider === "claude" ? viaClaude(options) : viaOpenAIStyle(options);
}

// Grok Bot can't be chatted with from outside. A webhook starts it working, and it answers in its own app.
async function viaWebhook({ connection, messages, onText = () => {}, signal }) {
  if (!/^https:\/\//.test(connection.baseUrl)) throw new Error("The webhook address should start with https://");
  let res;
  try {
    res = await fetch(connection.baseUrl, {
      method: "POST", redirect: "error", signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${connection.key}` },
      body: JSON.stringify({ source: "HQ", message: messages.at(-1).content }),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error("Couldn't reach Grok Bot. Copy the webhook address again and check your internet connection.");
  }
  if (res.status === 401 || res.status === 403) throw new Error("Grok Bot rejected the key. Copy it again from the webhook.");
  if (!res.ok) throw new Error(`Grok Bot answered with an error (${res.status}).`);
  const note = `Sent. ${connection.name} is starting on it. Look for the answer in the Grok Bot app.`;
  onText(note);
  return note;
}

async function callTool(runTool, name, input) {
  try {
    return { content: JSON.stringify(await runTool(name, input)), failed: false };
  } catch (e) {
    return { content: `Error: ${e.message}`, failed: true };
  }
}

async function viaClaude({ connection, system, messages, tools = [], runTool, onText = () => {}, signal }) {
  const client = new Anthropic({ apiKey: connection.key, ...(connection.baseUrl && { baseURL: connection.baseUrl }) });
  const model = connection.model;
  const history = [...messages];
  let spoken = "";
  let dropped = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 16000,
      system,
      cache_control: { type: "ephemeral" },
      messages: history,
      ...(tools.length && { tools: tools.map((t) => ({ ...t, eager_input_streaming: true })) }),
      // Voice needs quick answers, so think lightly. Older models don't take this setting.
      ...(/^claude-(fable|opus|sonnet|haiku)-5/.test(model) && { output_config: { effort: "low" } }),
      ...(REFUSAL_FALLBACK.has(model) && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
    }, { signal });
    let streamed = "";
    stream.on("text", (d) => { streamed += d; onText(d); });
    let reply;
    try {
      reply = await stream.finalMessage();
      dropped = 0;
    } catch (e) {
      // Unreadable tool input: ask again, but never after words have already been spoken.
      if (e instanceof Anthropic.APIError || signal?.aborted || streamed || dropped++ >= 2) throw e;
      continue;
    }
    spoken += streamed;
    if (reply.stop_reason === "refusal") throw new Error("Claude declined to answer that one. Try wording it differently.");
    if (reply.stop_reason !== "tool_use") {
      if (reply.stop_reason === "max_tokens") onText(" (That got cut off.)");
      return spoken;
    }
    // If a fallback model took over mid-reply, the first model's thinking and tool calls must not be echoed.
    const cut = reply.content.findLastIndex((b) => b.type === "fallback");
    const content = reply.content.filter((b, i) => i >= cut || b.type === "text" || b.type === "fallback");
    history.push({ role: "assistant", content });
    const results = [];
    for (const b of content) {
      if (b.type !== "tool_use") continue;
      const r = await callTool(runTool, b.name, b.input);
      results.push({ type: "tool_result", tool_use_id: b.id, content: r.content, is_error: r.failed });
    }
    history.push({ role: "user", content: results });
    if (streamed) { spoken += "\n"; onText("\n"); }
  }
  throw new Error("That took too many steps, so I stopped. Check what changed and try a smaller ask.");
}

async function viaOpenAIStyle({ connection, system, messages, tools = [], runTool, onText = () => {}, signal }) {
  const history = [{ role: "system", content: system }, ...messages];
  let spoken = "";
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await request(connection, "/chat/completions", {
      method: "POST", signal,
      body: JSON.stringify({
        model: connection.model, stream: true, messages: history,
        ...(connection.provider === "openclaw" && { user: "hq" }), // keeps one ongoing session with the bot
        ...(tools.length && { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } })) }),
      }),
    });
    const { text, calls } = await readReply(res, onText);
    spoken += text;
    if (!calls.length) return spoken;
    history.push({ role: "assistant", content: text || null, tool_calls: calls });
    for (const call of calls) {
      let input;
      try { input = JSON.parse(call.function.arguments || "{}"); } catch { input = null; }
      const r = await callTool(runTool, call.function.name, input);
      history.push({ role: "tool", tool_call_id: call.id, content: r.content });
    }
    if (text) { spoken += "\n"; onText("\n"); }
  }
  throw new Error("That took too many steps, so I stopped. Check what changed and try a smaller ask.");
}

async function request(connection, route, init = {}) {
  let res;
  try {
    res = await fetch(connection.baseUrl.replace(/\/+$/, "") + route, {
      ...init, redirect: "error",
      headers: { "content-type": "application/json", ...(connection.key && { authorization: `Bearer ${connection.key}` }) },
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new Error(`Couldn't reach ${connection.baseUrl}. Is it running, and is the address right?`);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 400);
    let detail = body;
    try { const j = JSON.parse(body); detail = j.error?.message ?? j.error ?? body; } catch { /* plain text */ }
    if (res.status === 401 || res.status === 403) throw new Error("The key was rejected. Paste it again in Settings.");
    throw new Error(`${connection.name} answered with an error (${res.status}): ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
  }
  return res;
}

async function readReply(res, onText) {
  let text = "";
  const calls = [];
  const take = (part) => {
    if (part?.content) { text += part.content; onText(part.content); }
    for (const c of part?.tool_calls ?? []) {
      // Some services leave out the index; a new id then means a new call.
      const at = c.index ?? (c.id && !calls.some((x) => x?.id === c.id) ? calls.length : Math.max(0, calls.length - 1));
      const extra = { ...c };
      delete extra.index;
      calls[at] ??= { ...extra, id: "", type: "function", function: { name: "", arguments: "" } };
      if (c.id) calls[at].id = c.id;
      if (c.function?.name) calls[at].function.name = c.function.name;
      calls[at].function.arguments += c.function?.arguments ?? "";
    }
  };
  if (!res.headers.get("content-type")?.includes("event-stream")) {
    take((await res.json()).choices?.[0]?.message);
  } else {
    const decoder = new TextDecoder();
    let buffer = "";
    const line = (l) => {
      if (!l.startsWith("data:")) return;
      const payload = l.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      const event = JSON.parse(payload);
      if (event.error) throw new Error(event.error.message ?? "The connection reported an error.");
      take(event.choices?.[0]?.delta);
    };
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      lines.forEach(line);
    }
    line(buffer);
  }
  return { text, calls: calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` })) };
}

export async function listModels(connection) {
  if (connection.provider === "grokbot") return [];
  if (connection.provider === "claude") {
    const client = new Anthropic({ apiKey: connection.key });
    const names = [];
    for await (const m of client.models.list()) names.push(m.id);
    return names;
  }
  const body = await (await request(connection, "/models")).json();
  return (body.data ?? []).map((m) => m.id);
}

export function explain(e) {
  if (e instanceof Anthropic.AuthenticationError) return "Claude rejected the key. Paste it again in Settings.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This Claude key isn't allowed to do that.";
  if (e instanceof Anthropic.NotFoundError) return "Claude doesn't know that model name. Pick another in Settings.";
  if (e instanceof Anthropic.RateLimitError) return "Claude is rate limiting this key. Wait a minute and try again.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Check your internet connection.";
  if (e instanceof Anthropic.APIError) return `Claude answered with an error: ${e.error?.error?.message ?? e.message}`;
  return e.message;
}
