// The personal side: bills, household money, goals and fitness habits.
import { iso, addDays } from "./dates.js";
import { newId as id } from "./id.js";

const text = (description, maxLength = 200) => ({ type: "string", description, maxLength });
const date = (description) => ({ type: "string", description: `${description} (YYYY-MM-DD)`, format: "date" });
const amount = (description) => ({ type: "number", description, minimum: 0.01, maximum: 1e9 });
const num = (description) => ({ type: "number", description, minimum: -1e9, maximum: 1e9 });
export const EVERY = ["once", "weekly", "biweekly", "monthly", "quarterly", "yearly"];
export const CATEGORIES = ["Housing", "Utilities", "Groceries", "Eating out", "Transport", "Insurance", "Health", "Kids", "Subscriptions", "Debt", "Fun", "Savings", "Income", "Other"];

const find = (list, wanted, label) => {
  const hit = list.find((x) => x.id === wanted);
  if (!hit) throw new Error(`No ${label} with id ${wanted}`);
  return hit;
};
const changes = (a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== "id"));
const named = (value, what) => { if (value !== undefined && !value.trim()) throw new Error(`${what} is empty`); };
const def = (description, properties, required, run) => ({
  description, run, ai: true, personal: true,
  input_schema: { type: "object", properties, required, additionalProperties: false },
});

/** The due date after this one. Monthly bills keep their day: the 31st becomes the 28th in February, then the 31st again. */
export function nextDue(bill) {
  if (bill.every === "weekly") return addDays(bill.due, 7);
  if (bill.every === "biweekly") return addDays(bill.due, 14);
  const [y, m] = bill.due.split("-").map(Number);
  const months = { monthly: 1, quarterly: 3, yearly: 12 }[bill.every];
  const last = new Date(y, m + months, 0).getDate();
  return iso(new Date(y, m - 1 + months, Math.min(bill.day, last)));
}

function pay(data, bill, { amount: paid = bill.amount, date: on = iso(), id: entryId = id() } = {}) {
  if (bill.paidOff) throw new Error(`${bill.name} is already paid`);
  const entry = { id: entryId, kind: "expense", what: bill.name, amount: paid, category: bill.category, date: on, billId: bill.id, billDue: bill.due };
  data.money.push(entry);
  if (bill.every === "once") bill.paidOff = true;
  else bill.due = nextDue(bill);
  return entry;
}

/** Records bills that pay themselves once their day arrives. Returns true if anything changed. */
export function settleAutopay(data, today = iso()) {
  let changed = false;
  for (const bill of data.bills) {
    while (bill.autopay && !bill.paidOff && bill.due <= today) {
      // A fixed id, so two devices recording the same autopayment write one entry, not two.
      const fixed = `${bill.id}-${bill.due}`;
      pay(data, bill, { date: bill.due, id: data.money.some((m) => m.id === fixed) ? id() : fixed });
      changed = true;
    }
  }
  return changed;
}

// A bill switched to autopay starts from its next due day; it doesn't invent past payments.
function skipPast(bill) {
  while (bill.autopay && bill.every !== "once" && bill.due < iso()) bill.due = nextDue(bill);
}

const billFields = {
  amount: amount("Amount in dollars"),
  every: { type: "string", enum: EVERY, description: "How often it comes" },
  category: { type: "string", enum: CATEGORIES, description: "Category" },
  autopay: { type: "boolean", description: "true if it pays itself; it is then recorded as paid on its due day" },
  notes: text("Notes, e.g. where to pay it. Never store passwords or full card numbers", 1000),
};
const goalFields = {
  area: { type: "string", enum: ["money", "fitness", "home", "growth", "family", "other"], description: "Part of life" },
  start: num("Where it starts, for measured goals"), current: num("Where it is now"), target: num("Where it should end. Leave out for a simple yes/no goal"),
  unit: text("Unit: $ for money, or lb, miles, books and so on", 20),
  by: { ...date("Aim to reach it by"), description: 'Aim to reach it by (YYYY-MM-DD, or "" for no date)' },
  notes: text("Why it matters, or the plan", 1000),
};
const goalMakesSense = (g) => { if (g.target !== undefined && g.target === g.start) throw new Error("The target needs to differ from the start"); };

export const PERSONAL_ACTIONS = {
  add_bill: def("Add a personal or household bill.", { name: text("Who or what it's for"), due: date("Next due date"), ...billFields }, ["name", "amount", "due", "every"], (data, a) => {
    named(a.name, "name");
    if (!a.due) throw new Error("A bill needs a due date");
    const bill = { id: id(), category: "Other", autopay: false, notes: "", paidOff: false, ...a, name: a.name.trim(), day: Number(a.due.slice(8)) };
    skipPast(bill);
    data.bills.push(bill);
    settleAutopay(data);
    return bill;
  }),
  update_bill: def("Change a personal bill. To record a payment use pay_bill.", { id: text("Bill id"), name: text("Name"), due: date("Next due date"), ...billFields }, ["id"], (data, a) => {
    const bill = find(data.bills, a.id, "bill");
    named(a.name, "name");
    if (a.due === "") throw new Error("A bill needs a due date");
    if (a.due && a.due !== bill.due) { bill.day = Number(a.due.slice(8)); bill.paidOff = false; }
    Object.assign(bill, changes(a));
    skipPast(bill);
    settleAutopay(data);
    return bill;
  }),
  pay_bill: def("Record that a personal bill was paid. This only keeps track; it doesn't send any money.", { id: text("Bill id"), amount: amount("Amount paid, if different this time"), date: date("Day it was paid, today if left out") }, ["id"], (data, a) => {
    const { date: on, amount: paid } = a;
    return pay(data, find(data.bills, a.id, "bill"), { amount: paid, date: on || undefined });
  }),
  undo_payment: def("Take back a recorded bill payment.", { id: text("Id of the money entry the payment created") }, ["id"], (data, a) => {
    const entry = find(data.money, a.id, "payment");
    if (!entry.billId) throw new Error("That isn't a bill payment");
    if (data.money.some((m) => m.billId === entry.billId && m.billDue > entry.billDue)) throw new Error("Undo the newer payment of this bill first");
    data.money = data.money.filter((m) => m !== entry);
    const bill = data.bills.find((b) => b.id === entry.billId);
    if (bill) Object.assign(bill, { due: entry.billDue, paidOff: false, autopay: false });
    return entry;
  }),
  add_money: def("Record personal money coming in or going out. Not for business jobs, and not for bills on the list (use pay_bill).", {
    kind: { type: "string", enum: ["income", "expense"], description: "In or out" }, what: text("Short description"), amount: amount("Dollars"),
    category: { type: "string", enum: CATEGORIES, description: "Category" }, date: date("Day, today if left out"),
  }, ["kind", "what", "amount"], (data, a) => {
    named(a.what, "what");
    const entry = { id: id(), category: a.kind === "income" ? "Income" : "Other", ...a, what: a.what.trim(), date: a.date || iso() };
    data.money.push(entry);
    return entry;
  }),
  add_goal: def("Add a personal goal, measured (start, current, target, unit) or a simple one to reach.", { title: text("The goal"), ...goalFields }, ["title", "area"], (data, a) => {
    named(a.title, "title");
    const goal = { id: id(), start: 0, unit: "", by: "", notes: "", done: false, createdOn: iso(), ...a, title: a.title.trim() };
    goal.current ??= goal.start;
    goalMakesSense(goal);
    data.goals.push(goal);
    return goal;
  }),
  update_goal: def("Update progress on a goal (set current), change it, or finish it with done=true.", { id: text("Goal id"), title: text("The goal"), ...goalFields, done: { type: "boolean", description: "Reached?" } }, ["id"], (data, a) => {
    const goal = find(data.goals, a.id, "goal");
    named(a.title, "title");
    const next = { ...goal, ...changes(a) };
    goalMakesSense(next);
    next.doneOn = next.done ? next.doneOn || iso() : "";
    return Object.assign(goal, next);
  }),
  add_habit: def("Add a fitness habit to repeat each week, such as a workout, a run or stretching.", { title: text("The habit"), perWeek: { type: "integer", description: "Times per week", minimum: 1, maximum: 7 } }, ["title", "perWeek"], (data, a) => {
    named(a.title, "title");
    const habit = { id: id(), days: [], createdOn: iso(), ...a, title: a.title.trim() };
    data.habits.push(habit);
    return habit;
  }),
  update_habit: def("Rename a fitness habit or change how often.", { id: text("Habit id"), title: text("The habit"), perWeek: { type: "integer", description: "Times per week", minimum: 1, maximum: 7 } }, ["id"], (data, a) => {
    named(a.title, "title");
    return Object.assign(find(data.habits, a.id, "habit"), changes(a));
  }),
  check_habit: def("Mark a fitness habit done, or not done, on a day.", { id: text("Habit id"), date: date("The day"), done: { type: "boolean", description: "Done that day?" } }, ["id", "date", "done"], (data, a) => {
    const habit = find(data.habits, a.id, "habit");
    if (!a.date || a.date > iso()) throw new Error("Pick today or an earlier day");
    habit.days = habit.days.filter((d) => d !== a.date);
    if (a.done) habit.days.push(a.date);
    habit.days = habit.days.sort().slice(-800);
    return habit;
  }),
};

export function personalSnapshot(data) {
  const today = iso();
  const monday = addDays(today, -((new Date().getDay() + 6) % 7));
  const month = data.money.filter((m) => m.date.slice(0, 7) === today.slice(0, 7));
  const sum = (kind) => Math.round(month.filter((m) => m.kind === kind).reduce((n, m) => n + m.amount, 0) * 100) / 100;
  return {
    bills: data.bills.filter((b) => !b.paidOff).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 40).map((b) => ({ id: b.id, name: b.name, amount: b.amount, due: b.due, every: b.every, autopay: b.autopay })),
    thisMonth: { moneyIn: sum("income"), moneyOut: sum("expense") },
    recentMoney: data.money.slice(-15).map((m) => ({ id: m.id, kind: m.kind, what: m.what, amount: m.amount, category: m.category, date: m.date })),
    goals: data.goals.filter((g) => !g.done).slice(0, 30).map((g) => ({ id: g.id, title: g.title, area: g.area, start: g.start, current: g.current, target: g.target, unit: g.unit, by: g.by })),
    fitnessHabits: data.habits.map((h) => ({ id: h.id, title: h.title, timesPerWeek: h.perWeek, doneThisWeek: h.days.filter((d) => d >= monday && d <= today) })),
  };
}
