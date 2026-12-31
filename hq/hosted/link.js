// The hosted page's stand-in for public/link.js: same exports, no server.
// Records live in the page's private database, and Jarvis runs on the viewer's own Claude account.
import { ACTIONS, runAction, snapshot } from "./lib/actions.js";
import { personalSnapshot, settleAutopay } from "./lib/personal.js";
import { systemPrompt } from "./lib/prompt.js";
import { emptyData, sampleData } from "./sample.js";

export const hosted = true;

/* ---------- surviving a new version of the page ---------- */
const hot = window.claude?.hot;
export const remember = (snap) => hot?.snapshot?.(snap);
export const recalled = hot?.ready ? await Promise.race([new Promise((r) => { hot.ready((d) => r(d ?? {})); }), new Promise((r) => { setTimeout(r, 1500, {}); })]) : hot?.data ?? {};

/* ---------- day or night ---------- */
// The viewer marks the page "dark" or "light". The app then writes its own "night" or "day" over it.
const root = document.documentElement, system = matchMedia("(prefers-color-scheme: dark)");
const looks = [];
let viewer = "";
const readLook = () => { const t = root.dataset.theme; if (t !== "dark" && t !== "light") return false; viewer = t; return true; };
readLook();
export const isDark = () => (viewer ? viewer === "dark" : system.matches);
export const onLook = (run) => looks.push(run);
new MutationObserver(() => { if (readLook()) looks.forEach((run) => run()); }).observe(root, { attributeFilter: ["data-theme"] });
system.addEventListener("change", () => looks.forEach((run) => run()));

/* ---------- state ---------- */
const LISTS = ["clients", "jobs", "tasks", "bills", "money", "goals", "habits"];
const settings = {
  businessName: "", ownerName: "", theme: "auto", sharePersonal: true, started: false,
  voice: { speak: true, autoListen: false, handsFree: false, voiceName: "", rate: 1.05 },
};
const mine = emptyData();
let pretend = null; // sample records, while looking around
let ask = null, home = null, handlers = null, ready = false;

const isSample = () => pretend !== null;
const store = { get data() { return pretend ?? mine; }, save() { if (!isSample()) keep(); } };
const allSettings = () => ({ ...settings, jarvis: { name: "Jarvis", provider: "claude", model: "" }, bot: { name: "Grok Bot", provider: "", model: "" }, phone: { enabled: false, devices: [] } });
const tell = () => { if (ready) handlers.onState({ remote: true, sample: isSample(), canSave: Boolean(home), data: structuredClone(store.data), settings: structuredClone(allSettings()), connected: { jarvis: Boolean(ask), bot: false } }); };

/* ---------- saving: one document per record, one write at a time per document ---------- */
const saved = new Map(); // path -> JSON as last stored
const waiting = new Map(); // path -> JSON to store, or null to delete
const writing = new Set();
const order = new Map(); // record id -> when it was added
let stamp = Date.now();
// The database may hand fields back in another order, so compare with the keys sorted.
const flat = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const refFor = (path) => home.db.doc(`${home.base}/${path}`);

function want(path, json) {
  const target = waiting.has(path) ? waiting.get(path) : saved.get(path) ?? null;
  if (target === json) return;
  waiting.set(path, json);
}
// Everything is queued before anything is written: a write can bring news straight back,
// and a record that isn't queued yet would look like one that was deleted elsewhere.
const flush = () => { for (const path of [...waiting.keys()]) write(path); };
async function write(path) {
  if (writing.has(path)) return;
  writing.add(path);
  while (waiting.has(path)) {
    const json = waiting.get(path);
    const put = () => (json === null ? refFor(path).delete() : refFor(path).set(JSON.parse(json)));
    try {
      await put().catch(async (e) => {
        if (e?.code !== "unavailable") throw e;
        await new Promise((r) => { setTimeout(r, 800 + Math.random() * 800); });
        return put();
      });
      if (json === null) saved.delete(path); else saved.set(path, json);
      if (waiting.get(path) === json) waiting.delete(path);
    } catch (e) {
      // Left in `waiting`, so the next change to anything tries this one again.
      handlers.onLost(e?.code === "quota_exceeded" ? "That didn't save: the storage for this page is full." : "That didn't save. Check your connection, then make any change to try again.");
      break;
    }
  }
  writing.delete(path);
}
function keep() {
  if (!home) return;
  for (const kind of LISTS) {
    const here = new Set();
    for (const item of mine[kind]) {
      const path = `lists/${kind}/${item.id}`;
      if (!order.has(item.id)) order.set(item.id, ++stamp);
      here.add(path);
      want(path, flat({ at: order.get(item.id), item }));
    }
    for (const path of new Set([...saved.keys(), ...waiting.keys()])) if (path.startsWith(`lists/${kind}/`) && !here.has(path)) want(path, null);
  }
  want("chat", flat({ jarvis: mine.chat.jarvis.slice(-40) }));
  flush(); // includes anything that failed earlier
}
const keepSettings = () => { if (home) { want("settings", flat(settings)); flush(); } };

/* ---------- loading, and changes made on another device ---------- */
function takeList(kind, snap) {
  const prefix = `lists/${kind}/`;
  const local = new Map(mine[kind].map((x) => [x.id, x]));
  const next = new Map();
  for (const path of [...saved.keys()]) if (path.startsWith(prefix) && !waiting.has(path)) saved.delete(path);
  for (const d of snap.docs) {
    const path = prefix + d.id, body = d.data();
    if (!body?.item || waiting.has(path)) continue;
    saved.set(path, flat(body));
    order.set(d.id, body.at ?? 0);
    next.set(d.id, structuredClone(body.item));
  }
  // A record still on its way out keeps the version on this screen.
  for (const [path, json] of waiting) if (path.startsWith(prefix) && json) { const id = path.slice(prefix.length); if (local.has(id)) next.set(id, local.get(id)); }
  mine[kind] = [...next.values()].sort((a, b) => order.get(a.id) - order.get(b.id));
}
const autopay = () => { if (ready && !isSample() && settleAutopay(mine)) { keep(); tell(); } };

async function openRecords() {
  const claude = window.claude;
  if (!claude?.use) return;
  const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
  const id = db && await user?.id();
  if (!id) return;
  const base = `data/users/${id}`;
  await new Promise((done, fail) => {
    const missing = new Set([...LISTS, "settings", "chat"]);
    const late = setTimeout(() => handlers.onLost("I can't reach your saved records yet. Check your connection. I'll keep trying."), 10000);
    const got = (part, take) => (snap) => {
      if (snap.metadata.fromCache && !ready) return; // wait for the real thing before showing or changing anything
      take(snap);
      missing.delete(part);
      if (!missing.size && !home) { clearTimeout(late); home = { db, base }; done(); }
      tell();
    };
    const lost = (e) => { clearTimeout(late); fail(e); if (ready) handlers.onLost("The connection to your saved records was lost. Reload the page before changing anything."); };
    for (const kind of LISTS) db.collection(`${base}/lists/${kind}`).onSnapshot(got(kind, (s) => takeList(kind, s)), lost);
    const one = (path, use) => db.doc(`${base}/${path}`).onSnapshot(got(path, (s) => { if (s.exists && !waiting.has(path)) { saved.set(path, flat(s.data())); use(structuredClone(s.data())); } }), lost);
    one("settings", (s) => Object.assign(settings, s, { voice: { ...settings.voice, ...s.voice } }));
    one("chat", (c) => { mine.chat.jarvis = c.jarvis ?? []; });
  });
}

export async function follow(h) {
  handlers = h;
  const [, claude] = await Promise.all([
    openRecords().catch(() => { throw new Error("records"); }),
    window.claude?.use ? window.claude.use("sample").catch(() => null) : null,
  ]).catch(() => [null, false]);
  if (claude === false) return h.onLost("Your saved records couldn't be opened. Close this page and open the link again.");
  ask = claude;
  if (!settings.started && LISTS.every((k) => !mine[k].length)) pretend = sampleData();
  ready = true;
  autopay();
  tell();
  setInterval(autopay, 15 * 60000);
}

/* ---------- what the buttons do ---------- */
export const getProviders = async () => ({ claude: { label: "Claude" } });
const str = (v, max) => String(v).trim().slice(0, max);

export async function post(path, body) {
  if (path === "action") {
    const result = structuredClone(runAction(store, body.name, body.args));
    tell();
    return { result };
  }
  if (path === "settings") {
    for (const k of ["ownerName", "businessName"]) if (k in body) settings[k] = str(body[k], 80);
    if (["auto", "day", "night"].includes(body.theme)) settings.theme = body.theme;
    if ("sharePersonal" in body) settings.sharePersonal = Boolean(body.sharePersonal);
    Object.assign(settings.voice, body.voice);
    keepSettings();
    tell();
    return {};
  }
  if (path === "start") {
    pretend = null;
    settings.started = true;
    keepSettings();
    tell();
    return {};
  }
  throw new Error("That needs the computer version of HQ.");
}

/* ---------- Jarvis ---------- */
const WHY = {
  not_granted: "I need your OK to use Claude. Reload the page and allow it when asked.",
  sampling_disabled: "Claude isn't available to pages on this account.",
  rate_limited: "You've hit a Claude usage limit. Give it a little while and try again.",
  session_expired: "You've been signed out of Claude. Sign in and try again.",
  refused: "I can't help with that one.",
};
const SCREENS = { type: "object", properties: { screen: { type: "string", enum: ["home", "jobs", "clients", "tasks", "personal", "settings"] } }, required: ["screen"], additionalProperties: false };

const small = (result) => {
  if (JSON.stringify(result).length < 28000) return result;
  return { ...result, clients: result.clients?.slice(0, 8), jobs: result.jobs?.slice(0, 8), note: "Shortened. Search for something narrower to see more." };
};

export async function stream(who, text, signal, onLine) {
  if (who !== "jarvis" || !ask) return "I can't reach Claude from this window.";
  const personal = settings.sharePersonal;
  const started = store.data;
  const note = (role, words) => { started.chat.jarvis.push({ role, text: words, at: Date.now() }); store.save(); };
  const run = (name, args) => {
    signal.throwIfAborted();
    if (store.data !== started) throw new Error("The records were switched. Ask again.");
    onLine({ tool: name, args });
    if (name === "open_screen") return "Opened";
    const result = small(structuredClone(runAction(store, name, args, { ai: true, personal })));
    tell();
    return result;
  };
  const actions = Object.entries(ACTIONS).filter(([, a]) => a.ai && (!a.personal || personal));
  let tools = [...actions.map(([name, a]) => ({ name, description: a.description, inputSchema: a.input_schema })), { name: "open_screen", description: "Show a screen of the app.", inputSchema: SCREENS }]
    .map((t) => ({ ...t, execute: (args) => run(t.name, args) }));

  const limits = await ask.limits().catch(() => null);
  const guide = () => `The actions, with their JSON Schemas: ${JSON.stringify(tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })))}`;
  let extra = isSample() ? "\n\nThe board holds made-up sample data for looking around. Changes work but aren't kept." : "";
  const canTool = Boolean(limits?.tools);
  if (canTool && limits.tools.maxCount < tools.length) {
    extra += `\n\nMake every change or lookup through the do_action tool. ${guide()}`;
    tools = [{ name: "do_action", description: "Runs one of the listed actions and returns its result.", inputSchema: { type: "object", properties: { name: { type: "string" }, args: { type: "object" } }, required: ["name", "args"] }, execute: ({ name, args }) => run(String(name), args) }];
  } else if (!canTool) {
    // This window can't run tools mid-answer, so Claude hands back its words and its changes together.
    extra += `\n\nYou have no tools in this window. Instead reply with only JSON: {"say": "what you say out loud", "actions": [{"name": "...", "args": {...}}]}. The actions run right after your reply, so word "say" as if they worked. Use an empty list if nothing changes. ${guide()}`;
  }
  const board = { ...snapshot(store.data), ...(personal && { personal: personalSnapshot(store.data) }), ...(!canTool && { clients: store.data.clients.slice(0, 150).map(({ id, name, phone, address }) => ({ id, name, phone, address })) }) };
  const turns = [
    { role: "user", content: systemPrompt(allSettings(), "jarvis") + extra },
    ...started.chat.jarvis.filter((m) => m.role !== "error").slice(-20).map((m) => ({ role: m.role, content: m.text })),
    { role: "user", content: `<board>${JSON.stringify(board)}</board>\n\n${text}` },
  ];
  note("user", text);
  let said = "";
  try {
    if (canTool) {
      const out = await ask(turns, { signal, tools, onText: ({ delta }) => { said += delta; onLine({ text: delta }); } });
      note("assistant", out.text.trim() || "Done.");
    } else {
      const out = await ask.json(turns, { signal, cache: false });
      const problems = [];
      for (const a of Array.isArray(out?.actions) ? out.actions : []) { try { run(a.name, a.args); } catch (e) { problems.push(e.message); } }
      const words = problems.length ? `That didn't all go through: ${problems.join(". ")}.` : String(out?.say || "Done.");
      onLine({ text: words });
      note("assistant", words);
    }
    return "";
  } catch (e) {
    if (said.trim()) note("assistant", said.trim());
    if (signal.aborted || e?.code === "cancelled") return "";
    if (["not_granted", "sampling_disabled"].includes(e?.code)) { ask = null; setTimeout(tell); }
    return WHY[e?.code] ?? "I lost the connection. Try that again.";
  }
}
