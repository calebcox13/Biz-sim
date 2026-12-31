// The Personal screen: overview, bills and money, goals, fitness.
import { h, iso, addDays, asDate, act, attempt, toast, money, dayName, inSentence, field, check, pickOne, openForm } from "./ui.js";

const EVERY = [["once", "Just once"], ["weekly", "Every week"], ["biweekly", "Every 2 weeks"], ["monthly", "Every month"], ["quarterly", "Every 3 months"], ["yearly", "Every year"]];
const CATEGORIES = ["Housing", "Utilities", "Groceries", "Eating out", "Transport", "Insurance", "Health", "Kids", "Subscriptions", "Debt", "Fun", "Savings", "Income", "Other"].map((c) => [c, c]);
const AREAS = [["money", "Money"], ["fitness", "Fitness"], ["home", "Home"], ["family", "Family"], ["growth", "Growth"], ["other", "Other"]];
const sum = (list) => list.reduce((n, x) => n + x.amount, 0);
const monday = () => addDays(iso(), -((new Date().getDay() + 6) % 7));
let monthsBack = 0;

/* ---------- forms ---------- */
const deleter = (ctx, kind, item) => item.id && h("button.btn.danger", { type: "button", onclick: () => ctx.remove(kind, item) }, "Delete");
const dollars = (value) => h("input", { type: "number", name: "amount", inputmode: "decimal", min: "0.01", step: "0.01", required: true, value: value ?? "" });

function billForm(ctx, b = {}) {
  openForm(b.id ? b.name : "New bill", [
    h(".two", {}, field("Bill", h("input", { name: "name", value: b.name ?? "", required: true, maxlength: 200, placeholder: "Rent, power, phone" })), field("Amount", dollars(b.amount))),
    h(".two", {}, field("Next due", h("input", { type: "date", name: "due", required: true, value: b.due ?? iso() })), field("Comes", pickOne("every", EVERY, b.every ?? "monthly"))),
    field("Category", pickOne("category", CATEGORIES, b.category ?? "Utilities")),
    check("autopay", "It pays itself. HQ marks it paid on the due day", b.autopay),
    field("Notes", h("textarea", { name: "notes", value: b.notes ?? "", maxlength: 1000 })),
  ], async (f) => {
    const args = { name: f.get("name"), amount: Number(f.get("amount")), due: f.get("due"), every: f.get("every"), category: f.get("category"), autopay: f.has("autopay"), notes: f.get("notes") };
    await (b.id ? act("update_bill", { id: b.id, ...args }) : act("add_bill", args));
    toast(b.id ? "Bill saved" : "Bill added");
  }, { save: b.id ? "Save bill" : "Add bill", extra: deleter(ctx, "bills", b) });
}
function moneyForm(kind = "expense") {
  openForm("Add money in or out", [
    h(".two", {}, field("Type", pickOne("kind", [["expense", "Spent"], ["income", "Came in"]], kind)), field("Amount", dollars())),
    field("What for", h("input", { name: "what", required: true, maxlength: 200, placeholder: "Groceries, paycheck" })),
    h(".two", {}, field("Category", pickOne("category", CATEGORIES, kind === "income" ? "Income" : "Groceries")), field("Day", h("input", { type: "date", name: "date", value: iso(), required: true }))),
  ], async (f) => {
    const isIncome = f.get("kind") === "income";
    await act("add_money", { kind: f.get("kind"), what: f.get("what"), amount: Number(f.get("amount")), category: isIncome ? "Income" : f.get("category"), date: f.get("date") });
    toast("Added");
  }, { save: "Add" });
}
function goalForm(ctx, g = {}) {
  const number = (name, label, value) => field(label, h("input", { type: "number", step: "any", inputmode: "decimal", name, value: value ?? "" }));
  openForm(g.id ? "Goal" : "New goal", [
    field("Goal", h("input", { name: "title", value: g.title ?? "", required: true, maxlength: 200, placeholder: "Save for a new van" })),
    h(".two", {}, field("Part of life", pickOne("area", AREAS, g.area ?? "money")), field("Reach it by", h("input", { type: "date", name: "by", value: g.by ?? "" }))),
    h("p.small.soft", {}, "Want a progress bar? Fill these in, such as 0 to 5000 $ or 200 to 185 lb. Otherwise leave them empty."),
    h(".two", {}, number("start", "Starting at", g.target === undefined ? "" : g.start), number("target", "Target", g.target)),
    h(".two", {}, g.id && g.target !== undefined ? number("current", "Now at", g.current) : h("span"), field("Counted in", h("input", { name: "unit", value: g.unit ?? "", maxlength: 20, placeholder: "$, lb, miles" }))),
    field("Notes", h("textarea", { name: "notes", value: g.notes ?? "", maxlength: 1000 })),
  ], async (f) => {
    const args = { title: f.get("title"), area: f.get("area"), by: f.get("by"), unit: f.get("unit").trim(), notes: f.get("notes") };
    for (const k of ["start", "current", "target"]) if (f.get(k)) args[k] = Number(f.get(k));
    await (g.id ? act("update_goal", { id: g.id, ...args }) : act("add_goal", args));
    toast(g.id ? "Goal saved" : "Goal added");
  }, { save: g.id ? "Save goal" : "Add goal", extra: deleter(ctx, "goals", g) });
}
function progressForm(g) {
  openForm(g.title, [field(`Where are you now${g.unit && g.unit !== "$" ? ` (${g.unit})` : ""}?`, h("input", { type: "number", step: "any", inputmode: "decimal", name: "current", required: true, value: g.current }))],
    async (f) => { await act("update_goal", { id: g.id, current: Number(f.get("current")) }); toast("Progress saved", "Undo", () => act("update_goal", { id: g.id, current: g.current })); }, { save: "Save progress" });
}
function habitForm(ctx, b = {}) {
  openForm(b.id ? "Habit" : "New fitness habit", [
    field("Habit", h("input", { name: "title", value: b.title ?? "", required: true, maxlength: 200, placeholder: "Lift, run, stretch" })),
    field("How often", pickOne("perWeek", [1, 2, 3, 4, 5, 6, 7].map((n) => [n, n === 7 ? "Every day" : `${n} ${n === 1 ? "time" : "times"} a week`]), b.perWeek ?? 3)),
  ], async (f) => {
    const args = { title: f.get("title"), perWeek: Number(f.get("perWeek")) };
    await (b.id ? act("update_habit", { id: b.id, ...args }) : act("add_habit", args));
  }, { save: b.id ? "Save habit" : "Add habit", extra: deleter(ctx, "habits", b) });
}

/* ---------- pieces ---------- */
const meter = (part, label) => {
  const fill = h("i");
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
  return h(".meter", { role: "img", "aria-label": label }, fill);
};
const header = (title, ...right) => h("header", {}, h("h2", {}, title), ...right);
const seeAll = (ctx, tab, label) => h("button.link.small", { onclick: () => ctx.openTab(tab) }, label);

function payBill(b) {
  attempt(async () => {
    const entry = await act("pay_bill", { id: b.id });
    toast(`${b.name} marked paid`, "Undo", () => act("undo_payment", { id: entry.id }));
  });
}
function billRow(ctx, b) {
  const late = b.due < iso();
  return h(".item", {},
    h("button.open", { onclick: () => billForm(ctx, b) }, h(".name", {}, b.name), h(`.small${late ? ".late" : ".soft"}`, {}, `${late ? "Was due" : "Due"} ${inSentence(b.due)}`)),
    h("b", {}, money(b.amount)),
    b.autopay ? h("span.tag", {}, "Autopay") : h("button.btn.slim", { onclick: () => payBill(b), "aria-label": `Mark ${b.name} paid` }, "Paid"));
}
const openBills = (data) => data.bills.filter((b) => !b.paidOff).sort((a, b) => a.due.localeCompare(b.due));

function goalRow(ctx, g) {
  const show = (n) => (g.unit === "$" ? money(n) : `${n.toLocaleString("en-US")}${g.unit ? ` ${g.unit}` : ""}`);
  const measured = g.target !== undefined;
  const part = measured ? (g.current - g.start) / (g.target - g.start) : 0;
  const finish = () => attempt(async () => { await act("update_goal", { id: g.id, done: !g.done }); if (!g.done) toast(`Reached: ${g.title}`, "Undo", () => act("update_goal", { id: g.id, done: false })); });
  return h(`.item${g.done ? ".reached" : ""}`, {},
    h(`button.tick${g.done ? ".on" : ""}`, { onclick: finish, "aria-label": `${g.done ? "Reopen" : "Reached"}: ${g.title}` }),
    h(".grow", {},
      h(".row", {}, h("button.open", { onclick: () => goalForm(ctx, g) }, h(".name", {}, g.title)), measured && !g.done && h("button.btn.slim", { onclick: () => progressForm(g) }, "Update")),
      measured && !g.done && meter(part, `${Math.round(Math.max(0, part) * 100)} percent there`),
      (measured || g.by) && h(".small.soft", {}, [measured && `${show(g.current)} now, aiming for ${show(g.target)}`, g.by && `by ${inSentence(g.by)}`].filter(Boolean).join(", "))));
}
const openGoals = (data, area) => data.goals.filter((g) => !g.done && (!area || g.area === area)).sort((a, b) => (a.by || "9999").localeCompare(b.by || "9999"));

/** Weeks in a row the habit was hit. This week counts once it's reached, and doesn't break the run before then. */
function streak(b) {
  const hit = (start) => b.days.filter((d) => d >= start && d < addDays(start, 7)).length >= b.perWeek;
  let start = monday(), n = hit(start) ? 1 : 0;
  while (hit(start = addDays(start, -7))) n++;
  return n;
}
// Each day is a pane of glass: foggy until you do it, clear once you have.
function habitRow(ctx, b) {
  const start = monday(), today = iso();
  const done = b.days.filter((d) => d >= start && d < addDays(start, 7)).length;
  const run = streak(b);
  return h(".habit", {},
    h("button.open", { onclick: () => habitForm(ctx, b) }, h(".name", {}, b.title), h(`.small${done >= b.perWeek ? ".ok" : ".soft"}`, {}, `${done} of ${b.perWeek} this week${run > 1 ? `, ${run} weeks running` : ""}`)),
    h(".panes", {}, Array.from({ length: 7 }, (_, i) => {
      const day = addDays(start, i), on = b.days.includes(day), name = asDate(day).toLocaleDateString("en-US", { weekday: "long" });
      return h(`button${on ? ".clear" : ""}${day === today ? ".now" : ""}`, { disabled: day > today, "aria-pressed": String(on), "aria-label": `${b.title}, ${name}`, onclick: () => attempt(() => act("check_habit", { id: b.id, date: day, done: !on })) }, name.slice(0, 1));
    })));
}

/* ---------- tabs ---------- */
function overview(ctx) {
  const { data } = ctx, bills = openBills(data), goals = openGoals(data), month = iso().slice(0, 7);
  const mine = data.money.filter((m) => m.date.slice(0, 7) === month);
  const came = sum(mine.filter((m) => m.kind === "income")), went = sum(mine.filter((m) => m.kind === "expense"));
  const ahead = sum(bills.filter((b) => b.due <= addDays(iso(), 7)));
  return h(".personal", {},
    h("section.pane.p-todo", {}, header("To-dos"), ctx.todos()),
    h("section.pane.p-bills", {}, header("Bills coming up", seeAll(ctx, "money", "All bills")), h(".scroll", { "data-keep": "p-bills" }, bills.length ? bills.slice(0, 5).map((b) => billRow(ctx, b)) : h(".empty", {}, "Add your bills once and HQ keeps track of what's due.", h("div", {}, h("button.btn", { onclick: () => billForm(ctx) }, "Add a bill"))))),
    h("section.pane.p-money", {}, header(asDate(iso()).toLocaleDateString("en-US", { month: "long" }), seeAll(ctx, "money", "Details")), h(".figures", {}, h("div", {}, h("b", {}, money(came)), h("span.soft", {}, "Came in")), h("div", {}, h("b", {}, money(went)), h("span.soft", {}, "Went out")), h("div", {}, h("b", {}, money(ahead)), h("span.soft", {}, "Bills within a week")))),
    h("section.pane.p-goals", {}, header("Goals", seeAll(ctx, "goals", "All goals")), h(".scroll", { "data-keep": "p-goals" }, goals.length ? goals.slice(0, 4).map((g) => goalRow(ctx, g)) : h(".empty", {}, "What are you working toward?", h("div", {}, h("button.btn", { onclick: () => goalForm(ctx) }, "Add a goal"))))),
    h("section.pane.p-fit", {}, header("Fitness", seeAll(ctx, "fitness", "All fitness")), h(".scroll", { "data-keep": "p-fit" }, data.habits.length ? data.habits.slice(0, 4).map((b) => habitRow(ctx, b)) : h(".empty", {}, "Pick a habit and clear a pane each day you do it.", h("div", {}, h("button.btn", { onclick: () => habitForm(ctx) }, "Add a habit"))))));
}

function moneyTab(ctx) {
  const { data } = ctx, bills = openBills(data);
  const now = new Date(), shown = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1), month = iso(shown).slice(0, 7);
  const mine = data.money.filter((m) => m.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date));
  const out = mine.filter((m) => m.kind === "expense"), came = sum(mine.filter((m) => m.kind === "income")), went = sum(out);
  const groups = Object.entries(Object.groupBy(out, (m) => m.category)).map(([name, list]) => [name, sum(list)]).sort((a, b) => b[1] - a[1]);
  const soon = bills.filter((b) => b.due <= addDays(iso(), 7));
  const step = (n) => () => { monthsBack += n; ctx.render(); };
  const undo = (m) => (m.billId ? attempt(async () => { await act("undo_payment", { id: m.id }); toast(`${m.what} payment taken back`); }) : ctx.remove("money", { ...m, title: m.what }));
  return h(".cols", {},
    h("section.pane", {}, header("Bills", soon.length > 0 && h("span.soft", {}, `${money(sum(soon))} due within a week`)),
      h(".scroll", { "data-keep": "bills" }, bills.length ? bills.map((b) => billRow(ctx, b)) : h("p.empty", {}, "No bills yet. Add rent, power, phone, insurance, and HQ tells you what's due."))),
    h("section.pane", {}, header(shown.toLocaleDateString("en-US", { month: "long", year: "numeric" }), h(".row", {}, h("button.btn.slim", { onclick: step(1) }, "Earlier"), monthsBack > 0 && h("button.btn.slim", { onclick: step(-1) }, "Later"))),
      h(".figures", {}, h("div", {}, h("b", {}, money(came)), h("span.soft", {}, "Came in")), h("div", {}, h("b", {}, money(went)), h("span.soft", {}, "Went out")), h("div", {}, h(`b${came < went ? ".late" : ""}`, {}, money(came - went)), h("span.soft", {}, "Left over"))),
      h(".scroll", { "data-keep": "spend" }, groups.length ? [h("h2", {}, "Where it went"), groups.map(([name, n]) => h(".spend", {}, h("span.cut", {}, name), meter(n / groups[0][1], `${name}, ${money(n)}`), h("b", {}, money(n))))] : h("p.empty", {}, "Nothing recorded this month. Paid bills show up here by themselves."))),
    h("section.pane", {}, header("Money in and out"),
      h(".scroll", { "data-keep": "entries" }, mine.length ? mine.map((m) => h(".item", {}, h(".grow", {}, h(".name", {}, m.what), h(".small.soft", {}, `${dayName(m.date)}, ${m.category}`)), h(`b${m.kind === "income" ? ".ok" : ""}`, {}, `${m.kind === "income" ? "+" : ""}${money(m.amount)}`), h("button.link.small", { onclick: () => undo(m), "aria-label": `${m.billId ? "Undo" : "Delete"} ${m.what}` }, m.billId ? "Undo" : "Delete"))) : h("p.empty", {}, "Log a paycheck or a grocery run to see your month take shape.")),
      h(".add", {}, h("button.btn", { onclick: () => moneyForm("expense") }, "Spent"), h("button.btn", { onclick: () => moneyForm("income") }, "Came in"))));
}

function goalsTab(ctx) {
  const open = openGoals(ctx.data), reached = ctx.data.goals.filter((g) => g.done).sort((a, b) => b.doneOn.localeCompare(a.doneOn));
  return h(".cols.lead", {},
    h("section.pane", {}, header("Working toward"), h(".scroll", { "data-keep": "goals" }, open.length ? open.map((g) => goalRow(ctx, g)) : h("p.empty", {}, "Nothing yet. Start with one you'd be glad to reach this year."))),
    h("section.pane", {}, header("Reached"), h(".scroll", { "data-keep": "reached" }, reached.length ? reached.map((g) => goalRow(ctx, g)) : h("p.empty", {}, "Goals you reach collect here."))));
}
function fitnessTab(ctx) {
  const { habits } = ctx.data, goals = openGoals(ctx.data, "fitness");
  return h(".cols.lead", {},
    h("section.pane", {}, header("This week"), h(".scroll", { "data-keep": "habits" }, habits.length ? habits.map((b) => habitRow(ctx, b)) : h("p.empty", {}, "Add a workout, a run or a stretch. Tap a day to clear its pane."))),
    h("section.pane", {}, header("Fitness goals", h("button.link.small", { onclick: () => goalForm(ctx, { area: "fitness" }) }, "Add goal")), h(".scroll", { "data-keep": "fit-goals" }, goals.length ? goals.map((g) => goalRow(ctx, g)) : h("p.empty", {}, "Set a weight, distance or lift to aim for."))));
}

let latest;
export function personalScreen(tab, ctx) {
  latest = ctx;
  return { overview, money: moneyTab, goals: goalsTab, fitness: fitnessTab }[tab](ctx);
}
/** The one main button for each tab. */
export function personalButton(tab) {
  const [label, run] = { money: ["Add bill", () => billForm(latest)], goals: ["New goal", () => goalForm(latest)], fitness: ["New habit", () => habitForm(latest)] }[tab] ?? [];
  return label && h("button.btn.main", { onclick: run }, label);
}
