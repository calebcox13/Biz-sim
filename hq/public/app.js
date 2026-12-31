import { Robot } from "./robot.js";
import { Voice } from "./voice.js";
import { $, act, addDays, asDate, attempt, bySlot, check, clock, dayName, field, h, inSentence, iso, mapsUrl, money, openForm, pickOne, post, toast, total } from "./ui.js";
import { personalScreen, personalButton } from "./personal.js";
import { follow, getProviders, hosted, isDark, onLook, recalled, remember, stream } from "./link.js";

/* ---------- state ---------- */
let S = null, providers = {};
let screen = "home", week = 0, jobsTab = "week", clientQuery = "", showDone = false;
let live = { bot: "" }; // text still streaming in
const remote = () => S.remote; // true on a paired phone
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
function jobForm(job = {}) {
  const isNew = !job.id;
  const names = h("datalist", { id: "names" }, S.data.clients.map((c) => h("option", { value: c.name })));
  const address = h("input", { name: "address", value: job.address ?? "", maxlength: 500 });
  const client = h("input", { name: "client", value: job.client ?? "", list: "names", required: true, maxlength: 120, disabled: !isNew, autocomplete: "off", onchange: () => { const c = S.data.clients.find((x) => x.name.toLowerCase() === client.value.trim().toLowerCase()); if (c && !address.value) address.value = c.address; } });
  const phone = S.data.clients.find((c) => c.id === job.clientId)?.phone;
  openForm(isNew ? "New job or quote" : job.client, [
    names,
    !isNew && (phone || job.address) && h(".row.wrap", {}, phone && h("a.btn", { href: `tel:${phone.replace(/[^+\d]/g, "")}` }, `Call ${phone}`), phone && h("a.btn", { href: `sms:${phone.replace(/[^+\d]/g, "")}` }, "Text"), job.address && h("a.btn", { href: mapsUrl([job.address]), target: "_blank", rel: "noopener noreferrer" }, "Directions")),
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
  const status = t.handoff && !t.done && { working: `${botName()} is on it`, sent: `Sent to ${botName()}`, replied: `${botName()} replied`, failed: `${botName()} couldn't do it` }[t.handoff.status];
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
    h("section.pane.a-own", {}, h("header", {}, h("h2", {}, "Personal"), h("button.link.small", { onclick: () => show("personal") }, "Bills, goals, fitness")), taskList("personal"), quickAdd("personal")),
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
    const col = h(`section.pane${day === iso() ? ".today" : day < iso() ? ".past" : ""}`, {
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

/* ---------- personal ---------- */
let personalTab = "overview";
function personal() {
  const tab = (id, label) => h("button", { "aria-pressed": String(personalTab === id), onclick: () => openTab(id) }, label);
  const openTab = (id) => { personalTab = id; render(); };
  return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, "Personal"), h(".tabs", {}, tab("overview", "Overview"), tab("money", "Bills & money"), tab("goals", "Goals"), tab("fitness", "Fitness")), personalButton(personalTab)),
    personalScreen(personalTab, { data: S.data, openTab, remove, render, todos: () => [taskList("personal"), quickAdd("personal")] }));
}

/* ---------- bot ---------- */
let botBusy = null;
function bot() {
  const name = botName();
  if (!S.connected.bot) return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, name)), h("section.pane", {}, h(".empty", {}, hosted ? `${name} lives here once it's connected. You chat with it, hand it to-dos, and read what it did.` : `Connect ${name} once and it lives here. Chat with it, hand it to-dos, and read what it did.`, h("div", {}, hosted ? "That needs the computer version of HQ. This page isn't allowed to reach other services." : remote() ? "Do that on your computer." : h("button.btn.main", { onclick: () => connectForm("bot") }, `Connect ${name}`)))));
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

/* ---------- Jarvis ---------- */
const touch = matchMedia("(pointer: coarse)").matches;
let asking = null, followUp = false, stayedQuiet = false;
const voice = new Voice({
  meter: !hosted, // the hosted page may turn speech into words, but may not open the microphone itself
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
    if (hosted && ["not-allowed", "service-not-allowed", "audio-capture"].includes(why)) {
      voice.canListen = false; mood();
      return toast(touch ? "The microphone isn't available here. Tap the microphone on your keyboard and talk instead." : "The microphone isn't available here. You can still type.");
    }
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
  foot.replaceChildren(...(!S.connected.jarvis ? remote() ? [] : [h("button.btn.main", { onclick: () => connectForm("jarvis") }, `Connect ${jarvisName()}`)]
    : asking || voice.speaking ? [h("button.link", { onclick: stopJarvis }, "Stop")]
    : S.settings.voice.handsFree ? [h("span.soft", {}, `Say "${jarvisName()}" any time`)] : [h("span.soft", {}, touch ? voice.canListen ? "Tap the microphone to talk" : "To talk, tap the microphone on your keyboard" : "Press Space to talk, Ctrl K to type")]));
}
function stopJarvis() { asking?.abort(); voice.hush(); voice.stopListening(); followUp = false; stayedQuiet = true; mood(); }
function micPressed() {
  if (asking || voice.speaking) return stopJarvis();
  if ((touch || hosted) && !voice.canListen) return askBox.focus();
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
  if (autoListen && !touch && !stayedQuiet && screen === "home" && !document.activeElement?.matches("input, textarea, select") && !$("#dialog").open) { stayedQuiet = true; followUp = true; voice.listen(); }
  else waitForName();
}
async function askJarvis(text) {
  if (asking) stopJarvis();
  voice.hush(); voice.stopListening();
  if (touch) voice.warmUp();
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
  const bills = S.data.bills.filter((b) => !b.paidOff && !b.autopay && b.due <= today);
  if (bills.length) out.push(bills.length === 1 ? `The ${bills[0].name} bill is ${bills[0].due === today ? "due today" : "overdue"}.` : `${bills.length} personal bills need paying.`);
  if (due.length) out.push(`${n(due.length, "to-do")} due.`);
  if (owed) out.push(`${money(owed)} is waiting to be collected.`);
  out.push("What do you need?");
  return out.join(" ");
}

/* ---------- connecting ---------- */
function connectForm(who) {
  const c = S.settings[who];
  const start = c.provider || (who === "bot" ? "grokbot" : "claude");
  const provider = pickOne("provider", Object.entries(providers).filter(([, p]) => who === "bot" || !p.oneWay).map(([id, p]) => [id, p.label]), start);
  const baseUrl = h("input", { name: "baseUrl", placeholder: "http://127.0.0.1:1234/v1", maxlength: 300 });
  const key = h("input", { name: "key", type: "password", autocomplete: "off", maxlength: 1000 });
  const model = h("input", { name: "model", list: "models", autocomplete: "off", maxlength: 300 });
  const models = h("datalist", { id: "models" });
  const help = h("p.small.soft"), address = field("Address", baseUrl), tools = check("tools", "Let it add and change jobs, clients and to-dos here", c.tools);
  const modelRow = h("div", {}, field("Model", model), models);
  const fill = (saved) => {
    const p = providers[provider.value];
    baseUrl.value = saved ? c.baseUrl : p.baseUrl ?? "";
    model.value = saved ? c.model : p.model ?? "";
    key.value = "";
    key.placeholder = saved && c.hasKey ? "Saved. Leave blank to keep it" : p.needsKey ? "Paste it here" : "Only if it needs one";
    address.style.display = ["grokbot", "openclaw", "ollama", "custom"].includes(provider.value) ? "" : "none";
    baseUrl.placeholder = p.oneWay ? "https://" : "http://127.0.0.1:1234/v1";
    modelRow.style.display = tools.style.display = p.oneWay ? "none" : "";
    if (!saved) $("input", tools).checked = p.tools !== false;
    help.replaceChildren(...(p.keyUrl ? [h("a.link", { href: p.keyUrl, target: "_blank", rel: "noopener noreferrer" }, `Get a ${p.label} key`), " (it's billed by use, separate from a chat subscription)."]
      : p.oneWay ? ["In the Grok Bot desktop app, ask your bot to add a webhook trigger to a routine that does whatever the message says. Open that routine and copy its web address and key here. Connecting sends one short test. Grok Bot answers in its own app, so if you want replies inside HQ, choose “Grok (chats inside HQ)” instead."]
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
  modelRow.append(loadModels);
  const name = h("input", { name: "name", value: c.name, required: true, maxlength: 40 });
  const saveIt = () => post("settings", { [who]: { name: name.value, provider: provider.value, baseUrl: baseUrl.value, model: model.value, key: key.value, tools: $("input", tools).checked } });
  openForm(`Connect ${c.name}`, [
    h(".two", {}, field("Name", name), field("Runs on", provider)), address,
    field("Key", key), help, modelRow, tools,
  ], async () => {
    const button = $("#dialog .btn.main");
    if (!providers[provider.value].oneWay && !model.value.trim()) throw new Error("Type or pick a model first.");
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
  const link = (who, what) => h("section.pane.stack", {}, h("h2", {}, s[who].name), h("p.soft", {}, what), h("p", {}, S.connected[who] ? h("span.ok", {}, `Connected to ${[providers[s[who].provider].label, s[who].model].filter(Boolean).join(", ")}`) : h("span.no", {}, "Not connected")), h("div", {}, h("button.btn.main", { onclick: () => connectForm(who) }, S.connected[who] ? "Change connection" : `Connect ${s[who].name}`)));
  return h(".screen", {}, h("header.pane.bar", {}, h("h1", {}, "Settings")), h(".settings", { "data-keep": "settings" },
    hosted && h("section.pane.stack", {}, h("h2", {}, s.jarvis.name), h("p", {}, S.connected.jarvis ? h("span.ok", {}, "Runs on your Claude account") : h("span.no", {}, "Can't reach Claude from this window")), h("p.soft", {}, "No key needed here. Talking to it counts toward your normal Claude usage.")),
    remote() && !hosted && h("section.pane.stack", {}, h("h2", {}, "This phone is paired"), h("p.soft", {}, "Change connections, keys and paired phones on your computer.")),
    !remote() && link("jarvis", "The voice in the middle. It sees your schedule, money and to-dos and can change them."),
    !remote() && phoneAccess(),
    !remote() && link("bot", "Your own bot. It gets its own screen, takes to-dos off your hands, and works alongside the one in the middle."),
    h("section.pane.stack", {}, h("h2", {}, "Voice"),
      flip("speak", "Speak replies out loud"), flip("autoListen", "Listen for my answer after it speaks"),
      !hosted && flip("handsFree", `Hands-free: always listen for "${s.jarvis.name}". While this is on, Edge or Chrome sends microphone audio to its speech service.`),
      h(".two", {}, field("Voice", h("select", { onchange: (e) => { save({ voice: { voiceName: e.target.value } }); voice.hush(); voice.say("At your service.", { name: e.target.value, rate: v.rate }); } }, h("option", { value: "" }, "Best available"), voice.voices().map((x) => h("option", { value: x.name, selected: x.name === v.voiceName }, x.name)))),
        field("Speed", h("select", { onchange: (e) => save({ voice: { rate: Number(e.target.value) } }) }, [[0.9, "Slower"], [1.05, "Normal"], [1.25, "Faster"]].map(([n, t]) => h("option", { value: n, selected: n === v.rate }, t)))))),
    h("section.pane.stack", {}, h("h2", {}, "You"), h(".two", {}, words("ownerName", "Your first name", "What should it call you?"), words("businessName", "Business name", "Shown to your assistants")),
      field("Look", h("select", { onchange: (e) => save({ theme: e.target.value }) }, [["auto", "Match my device"], ["day", "Daylight"], ["night", "Dusk"]].map(([id, t]) => h("option", { value: id, selected: id === s.theme }, t)))),
      h("p.small.soft", {}, hosted ? "Everything you add is saved privately under your Claude account and shows up on any device where you open this link. It is separate from the computer version. When you talk to the assistant, your message and the relevant records go to Claude." : "Everything is stored on this computer in the .hq folder in your home folder, with a daily backup kept for two weeks. When you talk to an assistant, your message and the relevant jobs, clients and to-dos go to the service you connected. Your bot never gets your bills, money, goals or fitness."),
      h("label.c", {}, h("input", { type: "checkbox", checked: s.sharePersonal, onchange: (e) => save({ sharePersonal: e.target.checked }) }), h("span", {}, `Let ${s.jarvis.name} see and update my bills, money, goals and fitness`)),
      hosted ? h("div", {}, h("button.btn", { onclick: () => attempt(async () => { await navigator.clipboard.writeText(JSON.stringify(S.data, null, 1)); toast("Copied. Paste it somewhere safe."); }) }, "Copy my data")) : h("div", {}, h("button.btn", { onclick: () => { const url = URL.createObjectURL(new Blob([JSON.stringify(S.data, null, 1)], { type: "application/json" })); h("a", { href: url, download: `hq-${iso()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); } }, "Save a copy of my data"))),
    !remote() && h("section.pane.stack", {}, h("h2", {}, `Let ${s.bot.name} reach you first`), h("p.soft", {}, `If ${s.bot.name} runs on this computer and can make web requests, paste it these instructions. It can then message you here and update your jobs without being asked. The token is private.`),
      h("div", {}, h("button.btn", { onclick: () => attempt(async () => { await navigator.clipboard.writeText(botGuide()); toast("Instructions copied"); }) }, "Copy instructions for the bot")))));
}
function phoneAccess() {
  const { phone } = S.settings;
  const showCode = (away) => attempt(async () => {
    const { code, address, qr } = await post("phone/code", { away });
    const n = qr.length + 8, svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", `0 0 ${n} ${n}`); svg.setAttribute("class", "qr"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Code to scan with your phone");
    path.setAttribute("d", qr.flatMap((row, y) => [...row].map((on, x) => (on === "1" ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join(""));
    svg.append(path);
    const d = $("#dialog");
    d.replaceChildren(h("h1", {}, "Pair your phone"), h(".stack", {}, h("p", {}, away ? "Scan this with your phone's camera while Tailscale is on." : "Put your phone on the same Wi-Fi, then scan this with its camera."), svg,
      h("p", {}, "Or open ", h("b", {}, address), " and type ", h("b.code", {}, `${code.slice(0, 4)} ${code.slice(4)}`)), h("p.small.soft", {}, "Works for 10 minutes. Then use Share, Add to Home Screen to keep it as an app. If the app asks for a code, type this same one."),
      h(".end", {}, h("button.btn.main", { onclick: () => d.close() }, "Done"))));
    d.showModal();
  });
  return h("section.pane.stack", {}, h("h2", {}, "HQ on your phone"),
    h("label.c", {}, h("input", { type: "checkbox", checked: phone.enabled, onchange: (e) => attempt(() => post("phone/access", { enabled: e.target.checked })) }), h("span", {}, "Let paired phones in. While this is on, HQ keeps running after you close the window. Your computer has to stay awake.")),
    S.phoneProblem && h("p.no", {}, S.phoneProblem),
    phone.enabled && h("div", {}, h("button.btn.main", { onclick: () => showCode(false) }, "Pair a phone at home")),
    phone.enabled && h("p.small.soft", {}, "At home it uses your own Wi-Fi without encryption, so don't pair on public Wi-Fi. For use on the road, and for talking to it on the phone, install the free app Tailscale on both devices, run “tailscale serve --bg 4748” on this computer, and paste the address it gives you."),
    phone.enabled && field("Away-from-home address", h("input", { id: "set-away", value: phone.address, placeholder: "https://your-computer.something.ts.net", onchange: (e) => attempt(() => post("phone/address", { address: e.target.value })) })),
    phone.enabled && phone.address && h("div", {}, h("button.btn", { onclick: () => showCode(true) }, "Pair for on the road")),
    phone.devices.map((d) => h(".item", {}, h(".grow", {}, h(".name", {}, d.name), h(".small.soft", {}, `Paired ${inSentence(d.addedOn)}`)), h("button.btn.slim", { onclick: () => attempt(async () => { await post("phone/forget", { id: d.id }); toast(`${d.name} can't get in any more`); }) }, "Remove"))));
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
const SCREENS = { home, jobs, clients, tasks, personal, bot, settings };
const ICONS = {
  home: "M4 4h16v16H4zM12 4v16M4 12h16", jobs: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", clients: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0",
  tasks: "M4 7l2 2 3-4M4 16l2 2 3-4M13 7h7M13 16h7", personal: "M4 11l8-7 8 7v9H4zM12 17.5c-2-1.4-3-2.4-3-3.7a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.3-1 2.3-3 3.7z", more: "M5 12h.01M12 12h.01M19 12h.01", bot: "M5 9h14v11H5zM8 4h8M12 4v5M9.5 14v1.5M14.5 14v1.5", settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
};
const hopper = () => ({ home: "Home", jobs: "Jobs", clients: "Clients", tasks: "To-dos", personal: "Personal", bot: botName(), settings: "Settings" });
let unread = 0;
function moreMenu(ids) {
  const d = $("#dialog");
  d.replaceChildren(h("h1", {}, "More"), h(".stack.menu", {}, ids.map((id) => h("button.btn", { onclick: () => { d.close(); show(id); } }, id === "bot" && unread ? `${hopper()[id]} (${unread} new)` : hopper()[id])), h("button.link", { onclick: () => d.close() }, "Close")));
  d.showModal();
}
function show(name) {
  screen = name;
  if (name === "bot") unread = 0;
  if (name !== "home" && voice.ear && !S.settings.voice.handsFree) voice.stopListening();
  render();
  scrollTo(0, 0);
  if (!document.activeElement?.matches("input")) $("#view").focus({ preventScroll: true });
}
function sampleNotice() {
  return h(".notice", {}, h("span", {}, S.canSave ? "Made-up sample data, so you can look around. Changes here aren't kept." : "Made-up sample data. This window can't save, so changes aren't kept."),
    S.canSave && h("button.btn.main", { onclick: () => attempt(async () => { await post("start", {}); show("home"); saySoFar(greeting()); }) }, "Start with mine"));
}
function render() {
  const night = S.settings.theme === "night" || (S.settings.theme === "auto" && isDark());
  document.documentElement.dataset.theme = night ? "night" : "day";
  const tucked = ["clients", "bot", "settings"]; // on a phone these sit behind More
  $("#rail").replaceChildren(...[...Object.entries(hopper()), ["more", "More"]].map(([id, label]) => {
    const here = screen === id || (id === "more" && tucked.includes(screen));
    const b = h(`button${id === "settings" ? ".last" : ""}${tucked.includes(id) ? ".tucked" : ""}${id === "more" ? ".more" : ""}`, { "aria-current": here ? "page" : undefined, onclick: () => (id === "more" ? moreMenu(tucked) : show(id)) });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;
    b.append(h("span.cut", {}, label));
    if ((id === "bot" || id === "more") && unread) b.append(h("span.count", { "aria-label": `${unread} new` }, unread));
    return b;
  }));
  // Fresh data redraws the screen, so carry over what was being typed and where things were scrolled.
  const view = $("#view"), focus = document.activeElement?.id;
  const typed = [...view.querySelectorAll("input[id], textarea[id]")].map((i) => [i.id, i.value, i.selectionStart]);
  const scrolled = new Map([...view.querySelectorAll("[data-keep]")].map((e) => [e.dataset.keep, "stick" in e.dataset && e.scrollHeight - e.scrollTop - e.clientHeight < 60 ? Infinity : e.scrollTop]));
  const next = SCREENS[screen]();
  view.replaceChildren(...(S.sample ? [sampleNotice()] : []), next);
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
onLook(() => S && render());
document.addEventListener("visibilitychange", () => { if (!S) return; if (document.hidden) voice.stopListening(); else { render(); waitForName(); } });
// Roll over to the new day if the window is left open overnight.
let day = iso();
setInterval(() => { if (iso() !== day) { day = iso(); if (S) render(); } }, 30000);

/** Shown on a phone that hasn't been let in yet. A scanned code pairs by itself. */
async function pairPhone() {
  const problem = h("p.no", { role: "alert" });
  const code = h("input", { "aria-label": "Pairing code", placeholder: "Code from your computer", autocomplete: "off", autocapitalize: "characters", maxlength: 12 });
  const go = async () => { try { await post("pair", { code: code.value }); location.replace("/"); } catch (e) { problem.textContent = e.message; } };
  document.documentElement.dataset.theme = isDark() ? "night" : "day";
  $("#rail").hidden = true;
  robot.mode = "off";
  $("#view").replaceChildren(h("section.pane.a-me.pairing", {}, robot.svg, h("h1", {}, "Pair this phone"), h("p.soft", {}, "On your computer, open HQ, then Settings, HQ on your phone, Pair a phone."), h("form.ask", { onsubmit: (e) => { e.preventDefault(); go(); } }, code, h("button.btn.main", {}, "Pair")), problem));
  const scanned = /^#pair=(\w{8})$/.exec(location.hash)?.[1];
  history.replaceState(null, "", "/");
  if (scanned) { code.value = scanned; go(); }
  return new Promise(() => {}); // the page reloads once paired
}
const hello = await getProviders();
if (!hello) await pairPhone();
providers = hello;
if (location.hash && !hosted) history.replaceState(null, "", "/");
({ screen, jobsTab, personalTab, clientQuery } = { screen, jobsTab, personalTab, clientQuery, ...recalled });
askBox.value = recalled.ask ?? "";
remember(() => ({ screen, jobsTab, personalTab, clientQuery, ask: askBox.value }));
if (hosted) {
  document.documentElement.dataset.theme = isDark() ? "night" : "day";
  $("#view").replaceChildren(h(".home", {}, center));
  robot.mode = "thinking"; askForm.style.display = "none"; saySoFar("Opening HQ.");
}
follow({
  onState: (next) => {
    const first = !S;
    S = next;
    render();
    if (!first) return;
    if (S.connected.jarvis && touch) saySoFar(greeting()); // a phone shouldn't start talking in your pocket
    else if (S.connected.jarvis) {
      // Voices load a moment after the page does.
      const go = () => { clearTimeout(timer); speak(greeting()); };
      const timer = setTimeout(go, 1500);
      if (window.speechSynthesis?.getVoices().length) go(); else window.speechSynthesis?.addEventListener("voiceschanged", () => { if (!said.textContent) go(); }, { once: true });
    } else saySoFar(hosted ? "I can't reach Claude from this window, so I can't talk. Everything else works." : remote() ? `${jarvisName()} isn't connected yet. Connect it on your computer first.` : "Give me a brain and I'll run the day with you. Connect Claude, ChatGPT, Grok or whatever you like best.");
  },
  onBotReply: ({ text, error }) => {
    if (screen !== "bot") { unread++; render(); }
    toast(error ? `${botName()} hit a problem: ${error}` : `${botName()}: ${text.length > 90 ? `${text.slice(0, 90)}…` : text}`, screen !== "bot" && "Read it", () => show("bot"));
    if (!asking && !voice.speaking && S.connected.jarvis && !voice.ear && !touch) { stayedQuiet = true; heard.textContent = ""; speak(error ? `${botName()} ran into a problem.` : `${botName()} just got back to you.`); }
  },
  onLost: (why) => {
    if (hosted && !S) return saySoFar(why, true);
    toast(why ?? (S?.remote ? "Can't reach your computer. Check it's awake with HQ running." : "HQ stopped running. Close this window and start it again."));
  },
});
