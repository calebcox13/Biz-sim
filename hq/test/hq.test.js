import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Store } from "../lib/store.js";
import { runAction, snapshot } from "../lib/actions.js";
import { converse } from "../lib/brain.js";
import { addDays, iso } from "../lib/dates.js";
import { createServer } from "../server.js";

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "hq-"));
const freshStore = () => new Store(tempDir());
const listen = (s) => new Promise((r) => s.listen(0, "127.0.0.1", () => r(s.address().port)));
const sse = (events, named) => events.map((e) => `${named ? `event: ${e.type}\n` : ""}data: ${JSON.stringify(e)}\n\n`).join("");

/** A fake AI service that plays back scripted replies and remembers what it was sent. */
async function fakeAI(t, replies) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    seen.push({ url: req.url, headers: req.headers, body: raw && JSON.parse(raw) });
    const r = replies.shift() ?? { status: 500, body: "{}" };
    res.writeHead(r.status ?? 200, { "content-type": r.type ?? "text/event-stream" });
    res.end(r.body);
  });
  const port = await listen(server);
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${port}`, seen };
}
async function app(t, store = freshStore()) {
  const server = createServer({ store });
  const port = await listen(server);
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${port}`;
  const post = (p, body, headers = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { store, base, port, post };
}
const openaiText = (text) => ({ body: sse([{ choices: [{ delta: { content: text } }] }]) + "data: [DONE]\n\n" });
const openaiCall = (name, args) => ({ body: sse([
  { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name, arguments: args.slice(0, 9) } }] } }] },
  { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(9) } }] } }] },
]) + "data: [DONE]\n\n" });
const claudeReply = (blocks, stop) => ({ body: sse([
  { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
  ...blocks.flatMap((b, index) => [
    { type: "content_block_start", index, content_block: b.type === "text" ? { type: "text", text: "" } : { ...b, input: {} } },
    { type: "content_block_delta", index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } },
    { type: "content_block_stop", index },
  ]),
  { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 2 } },
  { type: "message_stop" },
], true) });

test("finishing a repeating job books the next visit, and undo takes it back", () => {
  const store = freshStore();
  const job = runAction(store, "add_job", { client: "Ada", service: "Windows", status: "scheduled", date: iso(), price: 200, repeatWeeks: 4 });
  runAction(store, "update_job", { id: job.id, status: "done" });
  assert.equal(store.data.jobs.length, 2);
  assert.equal(store.data.jobs[1].date, addDays(iso(), 28));
  assert.equal(store.data.jobs[1].status, "scheduled");
  runAction(store, "update_job", { id: job.id, status: "paid" });
  assert.equal(store.data.jobs.length, 2, "paying must not book a second one");
  runAction(store, "update_job", { id: job.id, status: "scheduled" });
  assert.equal(store.data.jobs.length, 1);
  assert.equal(store.data.jobs[0].paidOn, "");
  runAction(store, "update_job", { id: job.id, status: "done" });
  assert.equal(store.data.jobs.length, 2);
});

test("bad input is refused and changes nothing", () => {
  const store = freshStore();
  const bad = [
    ["add_job", { client: "A", service: "W", status: "scheduled" }],
    ["add_job", { client: "A", service: "W", status: "scheduled", date: "2026-02-31" }],
    ["add_job", { client: "A", service: "W", status: "quote", price: -5 }],
    ["add_job", { client: "A", service: "W", status: "nope" }],
    ["add_task", { title: "x", area: "business", sneaky: 1 }],
    ["add_task", { title: " ", area: "business" }],
    ["constructor", {}],
  ];
  for (const [name, args] of bad) assert.throws(() => runAction(store, name, args), undefined, name + JSON.stringify(args));
  assert.throws(() => runAction(store, "delete_item", { kind: "tasks", id: "x" }, { ai: true }), /Unknown action/);
  assert.deepEqual([store.data.jobs, store.data.tasks, store.data.clients], [[], [], []]);
});

test("money adds up on the board", () => {
  const store = freshStore();
  const add = (status, price) => runAction(store, "add_job", { client: "A", service: "W", status, price, date: iso() });
  add("done", 100); add("done", 50.5); add("paid", 75); add("quote", 300);
  assert.deepEqual(snapshot(store.data).money, { owedToUs: 150.5, collectedThisMonth: 75, openQuotes: 300 });
  assert.equal(store.data.clients.length, 1, "same name means same client");
});

test("a damaged data file is kept aside and yesterday's backup is used", () => {
  const dir = tempDir();
  const store = new Store(dir);
  runAction(store, "add_task", { title: "Call Ada", area: "business" });
  runAction(store, "add_task", { title: "Buy pads", area: "business" });
  fs.writeFileSync(path.join(dir, "data.json"), "{oops");
  assert.equal(new Store(dir).data.tasks[0].title, "Call Ada");
  assert.ok(fs.readdirSync(dir).some((f) => f.includes("damaged")));
});

test("keys never reach the window, and are dropped when the service changes", async (t) => {
  const { store, base, post } = await app(t);
  await post("/api/settings", { jarvis: { provider: "openai", baseUrl: "https://api.openai.com/v1", model: "m", key: "sk-secret" } });
  const events = await fetch(`${base}/api/events`);
  const first = new TextDecoder().decode((await events.body.getReader().read()).value);
  assert.ok(first.includes('"hasKey":true') && !first.includes("sk-secret"));
  await post("/api/settings", { jarvis: { baseUrl: "https://elsewhere.example/v1" } });
  assert.equal(store.settings.jarvis.key, "");
});

test("other websites and wrong tokens are turned away", async (t) => {
  const { base, port, post, store } = await app(t);
  const task = { name: "add_task", args: { title: "x", area: "business" } };
  assert.equal((await post("/api/action", task, { origin: "https://evil.example" })).status, 403);
  assert.equal((await fetch(`${base}/api/action`, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(task) })).status, 415);
  const rebound = await new Promise((r) => http.get({ port, host: "127.0.0.1", path: "/api/providers", headers: { host: "evil.example" } }, (res) => { res.resume(); r(res.statusCode); }));
  assert.equal(rebound, 403);
  assert.equal((await fetch(`${base}/..%2fserver.js`)).status, 404);
  assert.equal((await post("/bot/message", { text: "hi" })).status, 401);
  assert.equal(store.data.tasks.length, 0);
  const auth = { authorization: `Bearer ${store.settings.botToken}` };
  assert.equal((await post("/bot/message", { text: "hi" }, auth)).status, 200);
  assert.equal((await post("/bot/action", task, auth)).status, 200);
  assert.equal((await post("/bot/action", { name: "delete_item", args: { kind: "tasks", id: store.data.tasks[0].id } }, auth)).status, 400);
  assert.equal(store.data.chat.bot[0].text, "hi");
});

test("Jarvis on an OpenAI-style service can change the board, streaming included", async (t) => {
  const ai = await fakeAI(t, [openaiCall("add_task", '{"title":"Call Ada","area":"business"}'), openaiText("Added.")]);
  const { store, post } = await app(t);
  await post("/api/settings", { jarvis: { provider: "custom", baseUrl: `${ai.url}/v1`, model: "m", key: "k" } });
  const lines = (await (await post("/api/chat", { who: "jarvis", text: "Remind me to call Ada" })).text()).trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(store.data.tasks[0].title, "Call Ada");
  assert.ok(lines.some((l) => l.tool === "add_task") && lines.at(-1).done);
  assert.equal(ai.seen[0].headers.authorization, "Bearer k");
  assert.equal(ai.seen[1].body.messages.at(-1).role, "tool");
  assert.deepEqual(store.data.chat.jarvis.map((m) => m.text), ["Remind me to call Ada", "Added."]);
});

test("Claude runs tools and gets results back in one message", async (t) => {
  const ai = await fakeAI(t, [
    claudeReply([{ type: "tool_use", id: "a", name: "one", input: { n: 1 } }, { type: "tool_use", id: "b", name: "two", input: {} }], "tool_use"),
    claudeReply([{ type: "text", text: "All set." }], "end_turn"),
  ]);
  const ran = [];
  const schema = { type: "object", properties: {}, required: [] };
  const said = await converse({
    connection: { provider: "claude", baseUrl: ai.url, model: "claude-opus-5-6", key: "k" }, system: "s", messages: [{ role: "user", content: "go" }],
    tools: [{ name: "one", description: "", input_schema: schema }, { name: "two", description: "", input_schema: schema }],
    runTool: (name, input) => { ran.push([name, input]); if (name === "two") throw new Error("nope"); return "ok"; },
  });
  assert.equal(said, "All set.");
  assert.deepEqual(ran, [["one", { n: 1 }], ["two", {}]]);
  const results = ai.seen[1].body.messages.at(-1).content;
  assert.deepEqual(results.map((r) => [r.tool_use_id, r.is_error]), [["a", false], ["b", true]]);
  assert.equal(ai.seen[0].body.output_config.effort, "low");
});

test("a to-do handed to the bot comes back with its answer, or the reason it failed", async (t) => {
  const ai = await fakeAI(t, [openaiText("Drafted the flyer."), { status: 401, type: "application/json", body: "{}" }]);
  const { store, post } = await app(t);
  await post("/api/settings", { bot: { provider: "openclaw", baseUrl: `${ai.url}/v1`, model: "openclaw/default", key: "k", tools: false } });
  const task = runAction(store, "add_task", { title: "Draft a flyer", area: "business" });
  const settled = async () => { while (store.data.tasks[0].handoff.status === "working") await new Promise((r) => setTimeout(r, 5)); return store.data.tasks[0].handoff; };
  await post("/api/handoff", { taskId: task.id });
  assert.deepEqual(await settled(), { status: "replied", reply: "Drafted the flyer." });
  assert.equal(store.data.tasks[0].done, false, "you decide when it is finished");
  assert.equal(ai.seen[0].body.tools, undefined);
  await post("/api/handoff", { taskId: task.id });
  assert.match((await settled()).reply, /key was rejected/);
});
