import { Robot } from "/robot.js";
import { Voice } from "/voice.js";

/* ---------- small helpers ---------- */
const $ = (s, from = document) => from.querySelector(s);
function h(tag, props = {}, ...kids) {
  const [name, ...classes] = tag.split(".");
  const e = document.createElement(name || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked" || k === "disabled") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(9).filter((k) => k || k === 0));
  return e;
}
const pad = (n) => String(n).padStart(2, "0");
const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const asDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = asDate(s); d.setDate(d.getDate() + n); return iso(d); };
const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
const clock = (t) => { if (!t) return "Any time"; const [hh, mm] = t.split(":").map(Number); return `${hh % 12 || 12}${mm ? `:${pad(mm)}` : ""} ${hh < 12 ? "am" : "pm"}`; };
const total = (jobs) => jobs.reduce((n, j) => n + j.price, 0);
const bySlot = (a, b) => (a.date + (a.time || "99")).localeCompare(b.date + (b.time || "99"));
function dayName(s) {
  if (!s) return "No date";
  const gap = Math.round((asDate(s) - asDate(iso())) / 864e5);
  if (gap === 0) return "Today";
  if (gap === 1) return "Tomorrow";
  if (gap === -1) return "Yesterday";
  const near = gap > 1 && gap < 7;
  return asDate(s).toLocaleDateString("en-US", near ? { weekday: "long" } : { weekday: "short", month: "short", day: "numeric" });
}
const inSentence = (s) => dayName(s).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
const mapsUrl = (stops) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stops.at(-1))}${stops.length > 1 ? `&waypoints=${stops.slice(0, -1).map(encodeURIComponent).join("%7C")}` : ""}`;

async function post(path, body) {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
const act = async (name, args) => (await post("action", { name, args })).result;
/** Runs something and shows the reason if it fails, so nothing fails silently. */
const attempt = (work) => work().catch((e) => toast(e.message === "Failed to fetch" ? "HQ isn't running. Close this window and start it again." : e.message));

function toast(text, action, run) {
  const t = h(".toast", {}, h("span", {}, text), action && h("button", { onclick: () => { t.remove(); attempt(async () => run()); } }, action));
  $("#toasts").append(t);
  while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
  setTimeout(() => t.remove(), action ? 9000 : 6000);
}

/* ---------- state ---------- */
let S = null, providers = {};
let screen = "home", week = 0, jobsTab = "week", clientQuery = "", showDone = false;
let live = { bot: "" }; // text still streaming in
const jarvisName = () => S.settings.jarvis.name;
const botName = () => S.settings.bot.name;

/* ---------- finishing things, with a wipe and an undo ---------- */
async function wipe(row, work) {
  const item = row.closest(".item, .card");
  if (item) { item.style.position = "relative"; item.classList.add("wiping"); await new Promise((r) => setTimeout(r, 430)); }
  try { await work(); } catch (e) { item?.classList.remove("wiping"); throw e; }
}
function tickTask(task, target) {
  attempt(() => wipe(target, async () => {
    await act("update_task", { id: task.id, done: !task.done });
    if (!task.done) toast(`Done: ${task.title}`, "Undo", () => act("update_task", { id: task.id, done: false }));
  }));
}
function moveJob(job, status, target) {
  const label = { done: `${job.client} finished`, paid: `${money(job.price)} collected from ${job.client}`, scheduled: `${job.client} booked` }[status];
  if (status === "scheduled" && !job.date) return jobForm({ ...job, status });
  attempt(() => wipe(target, async () => {
    const after = await act("update_job", { id: job.id, status });
    const next = after.nextId && !job.nextId && S.data.jobs.find((j) => j.id === after.nextId);
    toast(next ? `${label}. Next visit booked for ${inSentence(next.date)}.` : label, "Undo", () => act("update_job", { id: job.id, status: job.status }));
  }));
}
function remove(kind, item) {
  $("#dialog").close();
  attempt(async () => {
    const gone = await act("delete_item", { kind, id: item.id });
    toast(`Deleted ${item.title || item.name || `${item.client}'s job`}`, "Undo", () => act("restore_item", { kind, item: gone }));
  });
}

/* ---------- forms ---------- */
const field = (label, input) => h("label.f", {}, label, input);
const check = (name, label, checked) => h("label.c", {}, h("input", { type: "checkbox", name, checked }), h("span", {}, label));
const pickOne = (name, options, value) => h("select", { name }, options.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)));

function openForm(title, body, onsave, { extra, save = "Save" } = {}) {
  const d = $("#dialog");
  const problem = h("p.no", { role: "alert" });
  const form = h("form.stack", {
    onsubmit: async (e) => {
      e.preventDefault();
      try { await onsave(new FormData(form)); d.close(); } catch (err) { problem.textContent = err.message; }
    },
  }, body, problem, h(".end", {}, extra, h("button.btn", { type: "button", onclick: () => d.close() }, "Cancel"), h("button.btn.main", {}, save)));
  d.replaceChildren(h("h1", {}, title), form);
  if (!d.open) d.showModal();
}

function jobForm(job = {}) {
  const isNew = !job.id;
  const names = h("datalist", { id: "names" }, S.data.clients.map((c) => h("option", { value: c.name })));
  const address = h("input", { name: "address", value: job.address ?? "", maxlength: 500 });
  const client = h("input", { name: "client", value: job.client ?? "", list: "names", required: true, maxlength: 120, disabled: !isNew, autocomplete: "off", onchange: () => { const c = S.data.clients.find((x) => x.name.toLowerCase() === client.value.trim().toLowerCase()); if (c && !address.value) address.value = c.address; } });
  openForm(isNew ? "New job or quote" : job.client, [
    names,
    h(".two", {}, field("Client", client), field("Stage", pickOne("status", [["quote", "Quote sent"], ["scheduled", "Booked"], ["done", "Done, not paid"], ["paid", "Paid"]], job.status ?? "scheduled"))),
    field("Service", h("input", { name: "service", value: job.service ?? "Exterior windows", required: true, maxlength: 500 })),
    h(".two", {}, field("Day", h("input", { type: "date", name: "date", value: job.date ?? (isNew ? iso() : "") })), field("Time", h("input", { type: "time", name: "time", value: job.time ?? "" }))),
    h(".two", {}, field("Price", h("input", { type: "number", name: "price", min: 0, step: "0.01", value: job.price ?? "", placeholder: "0" })),
      field("Repeats", pickOne("repeatWeeks", [...new Set([0, 2, 4, 6, 8, 12, 26, 52, job.repeatWeeks ?? 0])].sort((a, b) => a - b).map((n) => [n, n === 0 ? "One time" : n === 52 ? "Every year" : `Every ${n} weeks`]), job.repeatWeeks ?? 0))),
    field("Address", address),
    field("Notes", h("textarea", { name: "notes", value: job.notes ?? "", maxlength: 2000 })),
  ], async (f) => {
    const args = { service: f.get("service"), status: f.get("status"), date: f.get("date"), time: f.get("time"), price: Number(f.get("price") || 0), repeatWeeks: Number(f.get("repeatWeeks")), address: f.get("address").trim(), notes: f.get("notes") };
    await (isNew ? act("add_job", { client: f.get("client"), ...args }) : act("update_job", { id: job.id, ...args }));
    toast(isNew ? "Job added" : "Job saved");
  }, { save: isNew ? "Add job" : "Save job", extra: !isNew && h("button.btn.danger", { type: "button", onclick: () => remove("jobs", job) }, "Delete") });
}
function clientForm(c = {}) {
  const history = S.data.jobs.filter((j) => j.clientId === c.id).sort((a, b) => bySlot(b, a));
  openForm(c.id ? c.name : "New client", [
    field("Name", h("input", { name: "name", value: c.name ?? "", required: true, maxlength: 120 })),
    h(".two", {}, field("Phone", h("input", { name: "phone", type: "tel", value: c.phone ?? "", maxlength: 60 })), field("Email", h("input", { name: "email", type: "email", value: c.email ?? "", maxlength: 200 }))),
    field("Address", h("input", { name: "address", value: c.address ?? "", maxlength: 500 })),
    field("Notes", h("textarea", { name: "notes", value: c.notes ?? "", placeholder: "Gate code, dogs, ladder needed", maxlength: 2000 })),
    history.length > 0 && h("div", {}, h("h2", {}, `Jobs, ${money(total(history.filter((j) => j.status === "paid")))} paid so far`), history.slice(0, 6).map((j) => h(".item", {}, h("button.open", { type: "button", onclick: () => jobForm(j) }, h(".name", {}, j.service), h(".small.soft", {}, `${dayName(j.date)}, ${money(j.price)}`)), stage(j)))),
  ], async (f) => {
    await act(c.id ? "update_client" : "add_client", { ...(c.id && { id: c.id }), ...Object.fromEntries(f) });
    toast(c.id ? "Client saved" : "Client added");
  }, { save: c.id ? "Save client" : "Add client", extra: c.id && h("button.btn.danger", { type: "button", onclick: () => remove("clients", c) }, "Delete") });
}
function taskForm(t) {
  openForm("To-do", [
    field("What", h("input", { name: "title", value: t.title, required: true, maxlength: 500 })),
    h(".two", {}, field("For", pickOne("area", [["business", "Business"], ["personal", "Personal"]], t.area)), field("Due", h("input", { type: "date", name: "due", value: t.due }))),
    field("Details", h("textarea", { name: "notes", value: t.notes, maxlength: 2000 })),
    check("priority", "This one matters most", t.priority),
  ], async (f) => {
    await act("update_task", { id: t.id, title: f.get("title"), area: f.get("area"), due: f.get("due"), notes: f.get("notes"), priority: f.has("priority") });
  }, { save: "Save to-do", extra: h("button.btn.danger", { type: "button", onclick: () => remove("tasks", t) }, "Delete") });
}

/* ---------- shared pieces ---------- */
const stage = (j) => h(`span.tag${j.status === "done" ? ".brass" : ""}`, {}, { quote: "Quote", scheduled: "Booked", done: "Not paid", paid: "Paid" }[j.status]);
const sortTasks = (a, b) => (b.priority - a.priority) || (a.due || "9999").localeCompare(b.due || "9999");

function jobRow(j) {
  const late = j.date < iso();
  return h(".item", {},
    h(`.when${late ? ".late" : ""}`, {}, late ? dayName(j.date) : clock(j.time)),
    h("button.open", { onclick: () => jobForm(j) }, h(".name", {}, j.client), h(".small.soft", {}, j.service), j.address && h(".small.soft", {}, j.address)),
    h("div", {}, h("b", {}, money(j.price))),
    h("button.btn.slim", { onclick: (e) => moveJob(j, "done", e.target), "aria-label": `Mark ${j.client} done` }, "Done"));
}
function taskRow(t) {
  const late = t.due && t.due < iso() && !t.done;
  const status = t.handoff && !t.done && { working: `${botName()} is on it`, replied: `${botName()} replied`, failed: `${botName()} couldn't do it` }[t.handoff.status];
  return h(`.item${t.priority && !t.done ? ".star" : ""}${t.done ? ".finished" : ""}`, {},
    h(`button.tick${t.done ? ".on" : ""}`, { onclick: (e) => tickTask(t, e.target), "aria-label": `${t.done ? "Reopen" : "Finish"}: ${t.title}` }),
    h("button.open", { onclick: () => taskForm(t) }, h(".name", {}, t.title),
      (t.due || status) && h(".small.soft", {}, t.due && h(`span${late ? ".late" : ""}`, {}, `${late ? "Was due" : "Due"} ${inSentence(t.due)}`), t.due && status && ". ", status)),
    S.connected.bot && !t.done && t.handoff?.status !== "working" && screen !== "home" && h("button.btn.slim", { onclick: () => attempt(() => post("handoff", { taskId: t.id })) }, t.handoff ? "Ask again" : `Give to ${botName()}`));
}
function quickAdd(area) {
  const input = h("input", { id: `add-${screen}-${area}`, placeholder: `Add a ${area} to-do`, "aria-label": `Add a ${area} to-do`, maxlength: 500, autocomplete: "off" });
  return h("form.add", { onsubmit: (e) => { e.preventDefault(); const title = input.value.trim(); if (title) attempt(async () => { await act("add_task", { title, area }); $(`#${input.id}`).value = ""; }); } }, input, h("button.btn", {}, "Add"));
}
const taskList = (area) => {
  const open = S.data.tasks.filter((t) => t.area === area && !t.done).sort(sortTasks);
  const done = showDone && screen === "tasks" ? S.data.tasks.filter((t) => t.area === area && t.done).sort((a, b) => b.doneOn.localeCompare(a.doneOn)).slice(0, 40) : [];
  return h(".scroll", { "data-keep": area }, open.length || done.length ? [...open, ...done].map(taskRow) : h("p.empty", {}, area === "business" ? "Nothing waiting on the business side." : "Nothing personal waiting."));
};

/* ---------- home ---------- */
const robot = new Robot();
const said = h(".said", { "aria-live": "polite" });
const heard = h(".heard");
const askBox = h("input", { id: "ask", autocomplete: "off", maxlength: 8000 });
const micIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
const micButton = h("button.mic", { type: "button", onclick: () => micPressed() });
micButton.innerHTML = micIcon;
const foot = h(".foot.small");
const askForm = h("form.ask", { onsubmit: (e) => { e.preventDefault(); const t = askBox.value.trim(); if (t) { askBox.value = ""; askJarvis(t); } } }, askBox, micButton);
const center = h("section.pane.a-me", {}, robot.svg, heard, said, askForm, foot);

function home() {
  const today = iso();
  const { jobs } = S.data;
  const run = jobs.filter((j) => j.status === "scheduled" && j.date <= today).sort(bySlot);
  const next = jobs.filter((j) => j.status === "scheduled" && j.date > today).sort(bySlot);
  const stops = run.filter((j) => j.date === today && j.address).map((j) => j.address);
  const monday = weekStart(0);
  const thisWeek = jobs.filter((j) => j.status !== "quote" && j.date >= monday && j.date < addDays(monday, 7));
  const owed = jobs.filter((j) => j.status === "done"), quotes = jobs.filter((j) => j.status === "quote");
  const month = jobs.filter((j) => j.paidOn?.slice(0, 7) === today.slice(0, 7));
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const go = (tab) => () => { jobsTab = tab; week = 0; show("jobs"); };
  return h(".home", {},
    h("section.pane.a-jobs", {},
      h("header", {}, h("div", {}, h("h1", {}, new Date().toLocaleDateString("en-US", { weekday: "long" })), h(".soft", {}, new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" }))), h("button.btn.slim", { onclick: () => jobForm() }, "New job")),
      h(".scroll", { "data-keep": "run" },
        run.length ? run.map(jobRow) : h(".empty", {}, jobs.length ? "No jobs today." : "Your jobs for the day show up here, in time order.", !jobs.length && h("div", {}, h("button.btn", { onclick: () => jobForm() }, "Add your first job"))),
        next.length > 0 && h("div", {}, h("h2", {}, "Coming up"), next.slice(0, 5).map((j) => h(".item", {}, h(".when", {}, dayName(j.date).replace("Tomorrow", "Tmrw").slice(0, 11)), h("button.open", { onclick: () => jobForm(j) }, h(".name", {}, j.client), h(".small.soft", {}, `${clock(j.time)}, ${j.service}`)), h("b", {}, money(j.price)))))),
      stops.length > 0 && h("a.link", { href: mapsUrl(stops), target: "_blank", rel: "noopener noreferrer" }, stops.length > 1 ? `Open today's route, ${stops.length} stops` : "Get directions")),
    center,
    h("section.pane.a-biz", {}, h("header", {}, h("h2", {}, "Business"), h("button.link.small", { onclick: () => show("tasks") }, "All to-dos")), taskList("business"), quickAdd("business")),
    h("section.pane.a-own", {}, h("header", {}, h("h2", {}, "Personal")), taskList("personal"), quickAdd("personal")),
    h("section.pane.a-money", {},
      h("button", { onclick: go("week") }, h("b", {}, money(total(thisWeek))), h("span.soft", {}, `On the books this week, ${count(thisWeek.length, "job")}`)),
      h("button", { onclick: go("board") }, h(`b${owed.length ? ".owed" : ""}`, {}, money(total(owed))), h("span.soft", {}, owed.length ? `Owed to you, ${count(owed.length, "job")}` : "Owed to you")),
      h("button", { onclick: go("board") }, h("b", {}, money(total(quotes))), h("span.soft", {}, `Waiting on ${count(quotes.length, "quote")}`)),
      h("button", { onclick: go("board") }, h("b", {}, money(total(month))), h("span.soft", {}, "Collected this month"))));
}

/* ---------- jobs ---------- */
const weekStart = (offset) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7); return iso(d); };
function jobs() {
  const tab = (id, label) => h("button", { "aria-pressed": String(jobsTab === id), onclick: () => { jobsTab = id; render(); } }, label);
  const monday = weekStart(week);
  return h(".screen", {},
    h("header.pane.bar", {}, h("h1", {}, jobsTab === "week" ? (week === 0 ? "This week" : `Week of ${asDate(monday).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`) : "Quote to paid"),
      jobsTab === "week" && h(".row", {}, h("button.btn.slim", { onclick: () => { week--; render(); }, "aria-label": "Earlier week" }, "Earlier"), week !== 0 && h("button.btn.slim", { onclick: () => { week = 0; render(); } }, "Today"), h("button.btn.slim", { onclick: () => { week++; render(); }, "aria-label": "Later week" }, "Later")),
      h(".tabs", {}, tab("week", "Week"), tab("board", "Quote to paid")), h("button.btn.main", { onclick: () => jobForm() }, "New job")),
    jobsTab === "week" ? weekView(monday) : boardView());
}
function weekView(monday) {
  return h(".cols.week", {}, Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    const list = S.data.jobs.filter((j) => j.date === day && j.status !== "quote").sort(bySlot);
    const col = h(`section.pane${day === iso() ? ".today" : ""}`, {
      ondragover: (e) => { e.preventDefault(); col.classList.add("drop"); }, ondragleave: () => col.classList.remove("drop"),
      ondrop: (e) => { e.preventDefault(); col.classList.remove("drop"); const id = e.dataTransfer.getData("text/plain"); const j = S.data.jobs.find((x) => x.id === id); if (j && j.date !== day) attempt(async () => { await act("update_job", { id, date: day }); toast(`${j.client} moved to ${inSentence(day)}`, "Undo", () => act("update_job", { id, date: j.date })); }); },
    },
      h("header", {}, h("h2", {}, `${asDate(day).toLocaleDateString("en-US", { weekday: "short" })} ${asDate(day).getDate()}`), list.length > 0 && h("span.small.soft", {}, money(total(list)))),
      h(".scroll", { "data-keep": day }, list.map((j) => h(`button.card${j.status !== "scheduled" ? ".over" : ""}`, { draggable: j.status === "scheduled" ? "true" : undefined, ondragstart: (e) => e.dataTransfer.setData("text/plain", j.id), onclick: () => jobForm(j) },
        h(".small.soft", {}, clock(j.time)), h(".name", {}, j.client), h(".small.soft", {}, j.service), h(".row.small", {}, h("b", {}, money(j.price)), j.status !== "scheduled" && stage(j)))),
      h("button.link.small", { onclick: () => jobForm({ date: day }) }, "Add job")));
    return col;
  }));
}
function boardView() {
  const month = iso().slice(0, 7);
  const cols = [["quote", "Quotes out", "Book it", "scheduled"], ["scheduled", "Booked", "Mark done", "done"], ["done", "Done, not paid", "Mark paid", "paid"], ["paid", "Paid this month"]];
  const none = { quote: "No quotes waiting on an answer.", scheduled: "Nothing booked.", done: "Everyone has paid.", paid: "Nothing collected yet this month." };
  return h(".cols", {}, cols.map(([status, title, label, to]) => {
    const list = S.data.jobs.filter((j) => j.status === status && (status !== "paid" || j.paidOn.slice(0, 7) === month)).sort(bySlot);
    if (status === "paid") list.reverse();
    return h("section.pane", {}, h("header", {}, h("h2", {}, title), h("b", {}, money(total(list)))),
      h(".scroll", { "data-keep": status }, list.length ? list.map((j) => h(".card", {}, h("button.open", { onclick: () => jobForm(j) }, h("div.name", {}, j.client)), h(".small.soft", {}, j.service),
        h(".row.small", {}, h("b", {}, money(j.price)), h(`span.soft${status === "scheduled" && j.date < iso() ? ".late" : ""}`, {}, status === "done" ? `Finished ${inSentence(j.doneOn)}` : dayName(j.date))),
        to && h("button.btn.slim", { onclick: (e) => moveJob(j, to, e.target) }, label))) : h("p.empty", {}, none[status])));
  }));
}

/* ---------- clients ---------- */
function clients() {
  const q = clientQuery.toLowerCase();
  const list = S.data.clients.filter((c) => [c.name, c.address, c.phone, c.notes].some((v) => v.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  return h(".screen", {},
    h("header.pane.bar", {}, h("h1", {}, "Clients"), h("input", { id: "client-search", placeholder: "Search name, street, phone", "aria-label": "Search clients", value: clientQuery, oninput: (e) => { clientQuery = e.target.value; render(); } }), h("button.btn.main", { onclick: () => clientForm() }, "New client")),
    h("section.pane", {}, h(".scroll", { "data-keep": "clients" }, list.length ? h("table.table", {}, h("thead", {}, h("tr", {}, ["Name", "Phone", "Address", "Next visit", "Paid so far"].map((t) => h("th", {}, t)))),
      h("tbody", {}, list.map((c) => {
        const mine = S.data.jobs.filter((j) => j.clientId === c.id);
        const next = mine.filter((j) => j.status === "scheduled" && j.date >= iso()).sort(bySlot)[0];
        return h("tr.go", { onclick: () => clientForm(c) }, h("td", {}, h("button.link", {}, c.name)), h("td", {}, c.phone), h("td", {}, c.address), h("td", {}, next ? dayName(next.date) : h("button.btn.slim", { onclick: (e) => { e.stopPropagation(); jobForm({ client: c.name, address: c.address }); } }, "Book")), h("td", {}, money(total(mine.filter((j) => j.status === "paid")))));
      }))) : h("p.empty", {}, q ? "No client matches that." : "Clients appear here as you add jobs, or add one yourself."))));
}

/* ---------- to-dos ---------- */
function tasks() {
  const col = (area, title) => h("section.pane", {}, h("header", {}, h("h2", {}, title)), taskList(area), quickAdd(area));
  return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, "To-dos"), h("button.btn", { "aria-pressed": String(showDone), onclick: () => { showDone = !showDone; render(); } }, showDone ? "Hide finished" : "Show finished")),
    h(".cols", {}, col("business", "Business"), col("personal", "Personal")));
}

/* ---------- bot ---------- */
let botBusy = null;
function bot() {
  const name = botName();
  if (!S.connected.bot) return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, name)), h("section.pane", {}, h(".empty", {}, `Connect ${name} once and it lives here. Chat with it, hand it to-dos, and read what it did.`, h("div", {}, h("button.btn.main", { onclick: () => connectForm("bot") }, `Connect ${name}`)))));
  const input = h("input", { id: "bot-input", placeholder: `Message ${name}`, "aria-label": `Message ${name}`, autocomplete: "off", maxlength: 8000 });
  const given = S.data.tasks.filter((t) => t.handoff && !t.done);
  const log = S.data.chat.bot;
  return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, name), log.length > 0 && h("button.btn.slim", { onclick: () => { if (confirm(`Clear the whole conversation with ${name}?`)) attempt(() => post("clear-chat", { who: "bot" })); } }, "Clear chat")),
    h(".talk", {}, h("section.pane", {},
      h(".scroll.log", { "data-keep": "log", "data-stick": "" }, log.length || live.bot ? log.map((m) => h(`.msg.${m.role}`, {}, m.text)) : h("p.empty", {}, `Say hello, or give ${name} something to do.`), botBusy && h(".msg", { id: "bot-live" }, live.bot || "Working on it")),
      h("form.add", { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t && !botBusy) { $("#bot-input").value = ""; messageBot(t); } } }, input, botBusy ? h("button.btn", { type: "button", onclick: () => botBusy.abort() }, "Stop") : h("button.btn.main", {}, "Send"))),
    h("section.pane", {}, h("header", {}, h("h2", {}, "Handed over")), h(".scroll", { "data-keep": "given" }, given.length ? given.map((t) => h("div", {}, taskRow(t), t.handoff.reply && h(".reply.small", {}, t.handoff.reply))) : h("p.empty", {}, `Press "Give to ${name}" on any to-do and its answer comes back here for you to check off.`)), h("button.link", { onclick: () => show("tasks") }, "Pick a to-do"))));
}
async function messageBot(text) {
  botBusy = new AbortController(); live.bot = "";
  await stream("bot", text, botBusy.signal, (l) => { if (l.text) { live.bot += l.text; const b = $("#bot-live"); if (b) { b.textContent = live.bot; const s = b.parentNode; s.scrollTop = s.scrollHeight; } } });
  botBusy = null; live.bot = ""; render();
}

/** Sends a message and hands back each piece of the reply as it arrives. Returns an error message or "". */
async function stream(who, text, signal, onLine) {
  try {
    const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who, text }), signal });
    if (!res.ok) return (await res.json()).error;
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "", problem = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return problem;
      const lines = (buffer + value).split("\n");
      buffer = lines.pop();
      for (const l of lines) { const o = JSON.parse(l); if (o.error) problem = o.error; else onLine(o); }
    }
  } catch { return signal.aborted ? "" : "The connection dropped. Try again."; }
}

/* ---------- Jarvis ---------- */
let asking = null, followUp = false, stayedQuiet = false;
const voice = new Voice({
  onWord: () => robot.pulse(),
  onSpeaking: (on) => { mood(); if (!on && !asking) afterSpeaking(); },
  onHeard: (text, final) => {
    const hands = S.settings.voice.handsFree;
    const name = jarvisName().toLowerCase();
    const at = text.toLowerCase().lastIndexOf(name);
    const forMe = followUp || at >= 0;
    if (forMe) { stayedQuiet = false; heard.textContent = text; }
    if (!final) return;
    voice.stopListening();
    if (!forMe) return;
    const request = (at >= 0 && at < 12 ? text.slice(at + name.length) : text).replace(/^[\s,.!?]+/, "");
    followUp = false;
    if (request) askJarvis(request);
    else if (hands || at >= 0) { followUp = true; speak("Yes?"); }
  },
  onListening: (on, failed) => { if (!on && !asking && !voice.speaking) { followUp = false; heard.textContent = ""; if (S.settings.voice.handsFree && !failed) setTimeout(waitForName, 250); } mood(); },
  onLevel: (n) => { robot.level = n; },
  onProblem: (why, text) => {
    if (why === "blocked") { addEventListener("pointerdown", () => { if (!asking && !voice.speaking) speak(text, false); }, { once: true }); return; }
    toast({ "not-allowed": "The microphone is blocked. Click the icon by the address bar or check your computer's microphone settings, then try again.", "audio-capture": "No microphone found. Plug one in, or type instead.", network: "Speech needs the internet. You can still type." , "no-speech-support": "This browser can't listen. Open HQ in Edge or Chrome, or type instead." }[why] ?? "I couldn't hear that. Try again, or type.");
  },
});
const speak = (text, showIt = true) => { if (showIt) saySoFar(text); if (S.settings.voice.speak) voice.say(text, { name: S.settings.voice.voiceName, rate: S.settings.voice.rate }); else if (!asking) afterSpeaking(); };
const saySoFar = (text, bad) => { said.textContent = text; said.classList.toggle("err", Boolean(bad)); said.scrollTop = said.scrollHeight; };

function mood() {
  robot.mode = !S.connected.jarvis ? "off" : voice.speaking ? "speaking" : asking ? "thinking" : voice.ear && (followUp || !S.settings.voice.handsFree) ? "listening" : "idle";
  if (voice.speaking && !S.connected.jarvis) robot.mode = "speaking";
  micButton.classList.toggle("on", robot.mode === "listening");
  micButton.setAttribute("aria-label", asking || voice.speaking ? "Stop" : robot.mode === "listening" ? "Stop listening" : "Talk");
  robot.svg.setAttribute("aria-label", `${jarvisName()} is ${{ off: "not connected", idle: "ready" }[robot.mode] ?? robot.mode}`);
  askBox.placeholder = S.connected.jarvis ? robot.mode === "listening" ? "Listening" : `Tell ${jarvisName()} what you need` : `Connect ${jarvisName()} to start talking`;
  askBox.setAttribute("aria-label", askBox.placeholder);
  askForm.hidden = !S.connected.jarvis;
  askForm.style.display = askForm.hidden ? "none" : "";
  foot.replaceChildren(...(!S.connected.jarvis ? [h("button.btn.main", { onclick: () => connectForm("jarvis") }, `Connect ${jarvisName()}`)]
    : asking || voice.speaking ? [h("button.link", { onclick: stopJarvis }, "Stop")]
    : S.settings.voice.handsFree ? [h("span.soft", {}, `Say "${jarvisName()}" any time`)] : [h("span.soft", {}, "Press Space to talk, Ctrl K to type")]));
}
function stopJarvis() { asking?.abort(); voice.hush(); voice.stopListening(); followUp = false; stayedQuiet = true; mood(); }
function micPressed() {
  if (asking || voice.speaking) return stopJarvis();
  if (robot.mode === "listening") return voice.stopListening();
  followUp = true;
  if (voice.ear) return mood(); // hands-free is already listening; now everything counts
  voice.listen();
}
function waitForName() { if (S.settings.voice.handsFree && S.connected.jarvis && !asking && !voice.speaking && !voice.ear && document.visibilityState === "visible") voice.listen(); }
// After Jarvis talks, it listens for an answer, but goes quiet if you don't give one.
function afterSpeaking() {
  const { autoListen } = S.settings.voice;
  if (!S.connected.jarvis || !voice.canListen || document.visibilityState !== "visible") return;
  if (autoListen && !stayedQuiet && screen === "home" && !document.activeElement?.matches("input, textarea, select") && !$("#dialog").open) { stayedQuiet = true; followUp = true; voice.listen(); }
  else waitForName();
}
async function askJarvis(text) {
  if (asking) stopJarvis();
  voice.hush(); voice.stopListening();
  const mine = asking = new AbortController();
  stayedQuiet = false;
  heard.textContent = text; saySoFar(""); mood();
  if (screen !== "home") toast(`Asked ${jarvisName()}: ${text}`);
  let full = "", waiting = "";
  const problem = await stream("jarvis", text, mine.signal, (l) => {
    if (l.tool === "open_screen" && SCREENS[l.args.screen]) show(l.args.screen);
    if (!l.text || mine !== asking) return;
    full += l.text; waiting += l.text; saySoFar(full);
    // Start talking at the first full sentence instead of waiting for the whole answer.
    const end = Math.max(waiting.lastIndexOf(". "), waiting.lastIndexOf("? "), waiting.lastIndexOf("! "), waiting.lastIndexOf("\n"));
    if (end >= 0 && S.settings.voice.speak) { voice.say(waiting.slice(0, end + 1), { name: S.settings.voice.voiceName, rate: S.settings.voice.rate }); waiting = waiting.slice(end + 1); }
  });
  if (mine !== asking) return;
  asking = null;
  if (problem) { saySoFar(problem, true); mood(); waitForName(); return; }
  if (mine.signal.aborted) { mood(); waitForName(); return; }
  if (!full.trim()) { full = waiting = "Done."; saySoFar(full); }
  if (waiting.trim() && S.settings.voice.speak) voice.say(waiting, { name: S.settings.voice.voiceName, rate: S.settings.voice.rate });
  else if (!voice.speaking) afterSpeaking();
  mood();
}
// The opening line is worked out from your own data, so it is instant and costs nothing.
function greeting() {
  const hour = new Date().getHours(), today = iso(), { jobs: all, tasks: todo } = S.data;
  const run = all.filter((j) => j.status === "scheduled" && j.date === today).sort(bySlot);
  const missed = all.filter((j) => j.status === "scheduled" && j.date < today);
  const owed = total(all.filter((j) => j.status === "done"));
  const due = todo.filter((t) => !t.done && t.due && t.due <= today);
  const n = (x, word) => `${x} ${word}${x === 1 ? "" : "s"}`;
  const out = [`Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}${S.settings.ownerName ? `, ${S.settings.ownerName}` : ""}.`];
  if (run.length) out.push(`${n(run.length, "job")} today for ${money(total(run))}, starting with ${run[0].client}${run[0].time ? ` at ${clock(run[0].time)}` : ""}.`);
  else if (all.length) out.push("No jobs on the books today.");
  if (missed.length) out.push(`${n(missed.length, "earlier job")} still ${missed.length === 1 ? "needs" : "need"} closing out.`);
  if (due.length) out.push(`${n(due.length, "to-do")} due.`);
  if (owed) out.push(`${money(owed)} is waiting to be collected.`);
  out.push("What do you need?");
  return out.join(" ");
}

/* ---------- connecting ---------- */
function connectForm(who) {
  const c = S.settings[who];
  const start = c.provider || (who === "bot" ? "openclaw" : "claude");
  const provider = pickOne("provider", Object.entries(providers).map(([id, p]) => [id, p.label]), start);
  const baseUrl = h("input", { name: "baseUrl", placeholder: "http://127.0.0.1:1234/v1", maxlength: 300 });
  const key = h("input", { name: "key", type: "password", autocomplete: "off", maxlength: 1000 });
  const model = h("input", { name: "model", list: "models", autocomplete: "off", maxlength: 300 });
  const models = h("datalist", { id: "models" });
  const help = h("p.small.soft"), address = field("Address", baseUrl), tools = check("tools", "Let it add and change jobs, clients and to-dos here", c.tools);
  const fill = (saved) => {
    const p = providers[provider.value];
    baseUrl.value = saved ? c.baseUrl : p.baseUrl ?? "";
    model.value = saved ? c.model : p.model ?? "";
    key.value = "";
    key.placeholder = saved && c.hasKey ? "Saved. Leave blank to keep it" : p.needsKey ? "Paste it here" : "Only if it needs one";
    address.style.display = ["openclaw", "ollama", "custom"].includes(provider.value) ? "" : "none";
    if (!saved) $("input", tools).checked = p.tools !== false;
    help.replaceChildren(...(p.keyUrl ? [h("a.link", { href: p.keyUrl, target: "_blank", rel: "noopener noreferrer" }, `Get a ${p.label} key`), " (it's billed by use, separate from a chat subscription)."]
      : provider.value === "openclaw" ? ["In its config, turn on gateway.http.endpoints.chatCompletions.enabled, restart it, then paste your gateway token as the key."]
      : provider.value === "custom" ? ["Works with any bot or service that speaks the OpenAI chat format. Ask for its base address, usually ending in /v1."] : ["Start Ollama first, then type the name of a model you've downloaded."]));
  };
  provider.addEventListener("change", () => fill(provider.value === c.provider));
  fill(Boolean(c.provider));
  const loadModels = h("button.link.small", { type: "button", onclick: () => attempt(async () => {
    loadModels.textContent = "Looking";
    await saveIt();
    const { models: list, error } = await post("models", { who });
    models.replaceChildren(...list.map((m) => h("option", { value: m })));
    loadModels.textContent = error ?? (list.length ? `Found ${list.length}. Clear the box to see them` : "None listed, type the name");
  }) }, "See which models it has");
  const name = h("input", { name: "name", value: c.name, required: true, maxlength: 40 });
  const saveIt = () => post("settings", { [who]: { name: name.value, provider: provider.value, baseUrl: baseUrl.value, model: model.value, key: key.value, tools: $("input", tools).checked } });
  openForm(`Connect ${c.name}`, [
    h(".two", {}, field("Name", name), field("Runs on", provider)), address,
    field(who === "bot" && start === "openclaw" ? "Key or token" : "Key", key), help,
    h("div", {}, field("Model", model), models, loadModels), tools,
  ], async () => {
    const button = $("#dialog .btn.main");
    if (!model.value.trim()) throw new Error("Type or pick a model first.");
    button.disabled = true; button.textContent = "Checking";
    try {
      await saveIt();
      const r = await post("test", { who });
      if (!r.ok) throw new Error(r.error);
    } finally { button.disabled = false; button.textContent = "Connect"; }
    toast(`${name.value} is connected`);
    if (who === "jarvis") { show("home"); setTimeout(() => speak(greeting()), 300); } else show("bot");
  }, { save: "Connect" });
}

/* ---------- settings ---------- */
function settings() {
  const s = S.settings, v = s.voice;
  const save = (patch) => attempt(() => post("settings", patch));
  const words = (key, label, placeholder) => field(label, h("input", { id: `set-${key}`, value: s[key], placeholder, maxlength: 80, onchange: (e) => save({ [key]: e.target.value }) }));
  const flip = (key, label) => h("label.c", {}, h("input", { type: "checkbox", checked: v[key], onchange: (e) => { save({ voice: { [key]: e.target.checked } }); if (key === "handsFree" && !e.target.checked) voice.stopListening(); } }), h("span", {}, label));
  const link = (who, what) => h("section.pane.stack", {}, h("h2", {}, s[who].name), h("p.soft", {}, what), h("p", {}, S.connected[who] ? h("span.ok", {}, `Connected to ${providers[s[who].provider].label}, ${s[who].model}`) : h("span.no", {}, "Not connected")), h("div", {}, h("button.btn.main", { onclick: () => connectForm(who) }, S.connected[who] ? "Change connection" : `Connect ${s[who].name}`)));
  return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, "Settings")), h(".settings", { "data-keep": "settings" },
    link("jarvis", "The voice in the middle. It sees your schedule, money and to-dos and can change them."),
    link("bot", "Your own bot. It gets its own screen, takes to-dos off your hands, and works alongside the one in the middle."),
    h("section.pane.stack", {}, h("h2", {}, "Voice"),
      flip("speak", "Speak replies out loud"), flip("autoListen", "Listen for my answer after it speaks"),
      flip("handsFree", `Hands-free: always listen for "${s.jarvis.name}". While this is on, Edge or Chrome sends microphone audio to its speech service.`),
      h(".two", {}, field("Voice", h("select", { onchange: (e) => { save({ voice: { voiceName: e.target.value } }); voice.hush(); voice.say("At your service.", { name: e.target.value, rate: v.rate }); } }, h("option", { value: "" }, "Best available"), voice.voices().map((x) => h("option", { value: x.name, selected: x.name === v.voiceName }, x.name)))),
        field("Speed", h("select", { onchange: (e) => save({ voice: { rate: Number(e.target.value) } }) }, [[0.9, "Slower"], [1.05, "Normal"], [1.25, "Faster"]].map(([n, t]) => h("option", { value: n, selected: n === v.rate }, t)))))),
    h("section.pane.stack", {}, h("h2", {}, "You"), h(".two", {}, words("ownerName", "Your first name", "What should it call you?"), words("businessName", "Business name", "Shown to your assistants")),
      field("Look", h("select", { onchange: (e) => save({ theme: e.target.value }) }, [["auto", "Follow my computer"], ["day", "Daylight"], ["night", "Dusk"]].map(([id, t]) => h("option", { value: id, selected: id === s.theme }, t)))),
      h("p.small.soft", {}, "Everything is stored on this computer in the .hq folder in your home folder, with a daily backup kept for two weeks. When you talk to an assistant, your message and the relevant jobs, clients and to-dos go to the service you connected."),
      h("div", {}, h("button.btn", { onclick: () => { const url = URL.createObjectURL(new Blob([JSON.stringify(S.data, null, 1)], { type: "application/json" })); h("a", { href: url, download: `hq-${iso()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); } }, "Save a copy of my data"))),
    h("section.pane.stack", {}, h("h2", {}, `Let ${s.bot.name} reach you first`), h("p.soft", {}, `If ${s.bot.name} runs on this computer and can make web requests, paste it these instructions. It can then message you here and update your jobs without being asked. The token is private.`),
      h("div", {}, h("button.btn", { onclick: () => attempt(async () => { await navigator.clipboard.writeText(botGuide()); toast("Instructions copied"); }) }, "Copy instructions for the bot")))));
}
const botGuide = () => `You can reach my HQ app (only while it is open, only from this computer).
Send this header with every request: Authorization: Bearer ${S.settings.botToken}
- See my schedule, money and to-dos: GET ${location.origin}/bot/board
- Message me: POST ${location.origin}/bot/message with JSON {"text": "..."}
- Change something: POST ${location.origin}/bot/action with JSON {"name": "...", "args": {...}}
  add_task: title, area (business|personal), due, notes, priority
  update_task: id, done
  add_client: name, phone, email, address, notes
  add_job: client, service, status (quote|scheduled|done|paid), date (YYYY-MM-DD), time (HH:MM), price, address, repeatWeeks, notes
  update_job: id plus any add_job field except client
  search_records: query
Use Content-Type: application/json.`;

/* ---------- navigation and drawing ---------- */
const SCREENS = { home, jobs, clients, tasks, bot, settings };
const ICONS = {
  home: "M4 4h16v16H4zM12 4v16M4 12h16", jobs: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", clients: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0",
  tasks: "M4 7l2 2 3-4M4 16l2 2 3-4M13 7h7M13 16h7", bot: "M5 9h14v11H5zM8 4h8M12 4v5M9.5 14v1.5M14.5 14v1.5", settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
};
const hopper = () => ({ home: "Home", jobs: "Jobs", clients: "Clients", tasks: "To-dos", bot: botName(), settings: "Settings" });
let unread = 0;
function show(name) {
  screen = name;
  if (name === "bot") unread = 0;
  if (name !== "home" && voice.ear && !S.settings.voice.handsFree) voice.stopListening();
  render();
  if (!document.activeElement?.matches("input")) $("#view").focus({ preventScroll: true });
}
function render() {
  const night = S.settings.theme === "night" || (S.settings.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = night ? "night" : "day";
  $("#rail").replaceChildren(...Object.entries(hopper()).map(([id, label]) => {
    const b = h(`button${id === "settings" ? ".last" : ""}`, { "aria-current": screen === id ? "page" : undefined, onclick: () => show(id) });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;
    b.append(h("span.cut", {}, label));
    if (id === "bot" && unread) b.append(h("span.count", { "aria-label": `${unread} new` }, unread));
    return b;
  }));
  // Fresh data redraws the screen, so carry over what was being typed and where things were scrolled.
  const view = $("#view"), focus = document.activeElement?.id;
  const typed = [...view.querySelectorAll("input[id], textarea[id]")].map((i) => [i.id, i.value, i.selectionStart]);
  const scrolled = new Map([...view.querySelectorAll("[data-keep]")].map((e) => [e.dataset.keep, "stick" in e.dataset && e.scrollHeight - e.scrollTop - e.clientHeight < 60 ? Infinity : e.scrollTop]));
  const next = SCREENS[screen]();
  view.replaceChildren(next);
  for (const [id, value, caret] of typed) {
    const i = document.getElementById(id);
    if (!i) continue;
    if (i.value !== value) i.value = value;
    if (id === focus) { i.focus({ preventScroll: true }); try { i.setSelectionRange(caret, caret); } catch { /* not a text box */ } }
  }
  for (const e of view.querySelectorAll("[data-keep]")) e.scrollTop = scrolled.has(e.dataset.keep) ? Math.min(scrolled.get(e.dataset.keep), e.scrollHeight) : "stick" in e.dataset ? e.scrollHeight : 0;
  mood();
}

addEventListener("keydown", (e) => {
  if (!S) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (S.connected.jarvis) { show("home"); askBox.focus(); } return; }
  if ($("#dialog").open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Escape") return stopJarvis();
  if (e.target.matches("input, textarea, select")) return;
  if (e.code === "Space" && !e.repeat && !e.target.matches("button, a") && S.connected.jarvis) { e.preventDefault(); return micPressed(); }
  if (e.key.toLowerCase() === "n") { e.preventDefault(); return jobForm(); }
  const nth = Object.keys(SCREENS)[Number(e.key) - 1];
  if (nth) show(nth);
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => S && render());
document.addEventListener("visibilitychange", () => { if (!S) return; if (document.hidden) voice.stopListening(); else { render(); waitForName(); } });
// Roll over to the new day if the window is left open overnight.
let day = iso();
setInterval(() => { if (iso() !== day) { day = iso(); if (S) render(); } }, 30000);

providers = await (await fetch("/api/providers")).json();
const events = new EventSource("/api/events");
let lost;
events.addEventListener("state", (e) => {
  clearTimeout(lost); lost = null;
  const first = !S;
  S = JSON.parse(e.data);
  render();
  if (!first) return;
  if (S.connected.jarvis) {
    // Voices load a moment after the page does.
    const go = () => { clearTimeout(timer); speak(greeting()); };
    const timer = setTimeout(go, 1500);
    if (window.speechSynthesis?.getVoices().length) go(); else window.speechSynthesis?.addEventListener("voiceschanged", () => { if (!said.textContent) go(); }, { once: true });
  } else saySoFar(`Give me a brain and I'll run the day with you. Connect Claude, ChatGPT, Grok or whatever you like best.`);
});
events.addEventListener("bot-reply", (e) => {
  const { text, error } = JSON.parse(e.data);
  if (screen !== "bot") { unread++; render(); }
  toast(error ? `${botName()} hit a problem: ${error}` : `${botName()}: ${text.length > 90 ? `${text.slice(0, 90)}…` : text}`, screen !== "bot" && "Read it", () => show("bot"));
  if (!asking && !voice.speaking && S.connected.jarvis && !voice.ear) { stayedQuiet = true; heard.textContent = ""; speak(error ? `${botName()} ran into a problem.` : `${botName()} just got back to you.`); }
});
events.onerror = () => { lost ??= setTimeout(() => toast("HQ stopped running. Close this window and start it again."), 8000); };
