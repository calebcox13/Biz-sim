// Every change to the business data goes through these actions, whether it came
// from a click, from Jarvis, or from the bot. One set of rules, one place.
import crypto from "node:crypto";
import { iso, addDays, isRealDate } from "./dates.js";
import { PERSONAL_ACTIONS } from "./personal.js";

const id = () => crypto.randomBytes(5).toString("hex");
const text = (description, maxLength = 500) => ({ type: "string", description, maxLength });
const date = (description) => ({ type: "string", description: `${description} (YYYY-MM-DD, or "" for none)`, format: "date" });
const time = { type: "string", description: 'Start time, 24h HH:MM, or "" for none', format: "time" };
const AREAS = ["business", "personal"];
const KINDS = ["tasks", "clients", "jobs", "bills", "money", "goals", "habits"];
const STATUSES = ["quote", "scheduled", "done", "paid"];

const jobFields = {
  service: text("What is being done, e.g. 'Exterior windows, 24 panes'"),
  date: date("Day of the job"),
  time,
  price: { type: "number", description: "Price in dollars", minimum: 0 },
  address: text("Job address. Leave out to use the client's address"),
  status: { type: "string", enum: STATUSES, description: "quote = price sent, not booked. scheduled = booked. done = finished, money still owed. paid = collected" },
  repeatWeeks: { type: "integer", description: "Repeat every N weeks, 0 for one-off", minimum: 0, maximum: 104 },
  notes: text("Notes", 2000),
};
const clientFields = {
  phone: text("Phone", 60), email: text("Email", 200), address: text("Address"),
  notes: text("Gate codes, dogs, ladders, preferences", 2000),
};
const taskFields = {
  area: { type: "string", enum: AREAS, description: "business or personal" },
  due: date("Due date"),
  notes: text("Extra detail", 2000),
  priority: { type: "boolean", description: "true if it matters most" },
};

const find = (list, wanted, label) => {
  const hit = list.find((x) => x.id === wanted);
  if (!hit) throw new Error(`No ${label} with id ${wanted}`);
  return hit;
};
const defined = (args) => Object.fromEntries(Object.entries(args).filter(([k, v]) => k !== "id" && v !== undefined));

function clientByName(data, name) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) throw new Error("client name is empty");
  const existing = data.clients.find((c) => c.name.toLowerCase() === wanted);
  if (existing) return existing;
  const created = { id: id(), name: name.trim(), phone: "", email: "", address: "", notes: "", createdOn: iso() };
  data.clients.push(created);
  return created;
}

// Stamps dates as a job moves along, and books the next visit of a repeating job.
function settle(data, job) {
  const finished = job.status === "done" || job.status === "paid";
  if (job.status === "scheduled" && !job.date) throw new Error("A scheduled job needs a date");
  job.doneOn = finished ? job.doneOn || iso() : "";
  job.paidOn = job.status === "paid" ? job.paidOn || iso() : "";
  if (finished && job.repeatWeeks > 0 && !job.nextId) {
    let day = addDays(job.date || iso(), job.repeatWeeks * 7);
    while (day <= iso()) day = addDays(day, job.repeatWeeks * 7);
    const next = { ...job, id: id(), status: "scheduled", date: day, doneOn: "", paidOn: "" };
    data.jobs.push(next);
    job.nextId = next.id;
  } else if (!finished && job.nextId) {
    // Marked done by mistake: take back the visit that was booked because of it.
    data.jobs = data.jobs.filter((j) => j.id !== job.nextId || j.status !== "scheduled");
    delete job.nextId;
  }
}

const def = (description, properties, required, run, ai = true) => ({
  description, ai, run,
  input_schema: { type: "object", properties, required, additionalProperties: false },
});

export const ACTIONS = {
  add_task: def("Add a to-do.", { title: text("Short, starts with a verb"), ...taskFields }, ["title", "area"], (data, a) => {
    if (!a.title.trim()) throw new Error("title is empty");
    const task = { id: id(), due: "", notes: "", priority: false, done: false, ...a, title: a.title.trim(), createdOn: iso() };
    data.tasks.push(task);
    return task;
  }),
  update_task: def("Change a to-do or tick it off with done=true.",
    { id: text("Task id"), title: text("Title"), ...taskFields, done: { type: "boolean", description: "Finished?" } }, ["id"], (data, a) => {
      const task = find(data.tasks, a.id, "task");
      Object.assign(task, defined(a));
      task.doneOn = task.done ? task.doneOn || iso() : "";
      return task;
    }),
  add_client: def("Add a client. If the name already exists, that client is updated instead.",
    { name: text("Client name", 120), ...clientFields }, ["name"], (data, a) => {
      const client = clientByName(data, a.name);
      return Object.assign(client, { ...a, name: client.name });
    }),
  update_client: def("Change a client's details.", { id: text("Client id"), name: text("Name", 120), ...clientFields }, ["id"], (data, a) => {
    const client = find(data.clients, a.id, "client");
    if (a.name !== undefined && !a.name.trim()) throw new Error("name is empty");
    Object.assign(client, defined(a));
    for (const j of data.jobs) if (j.clientId === client.id) j.client = client.name;
    return client;
  }),
  add_job: def("Add a job or a quote. Creates the client if the name is new.",
    { client: text("Client name", 120), ...jobFields }, ["client", "service", "status"], (data, a) => {
      if (a.status === "scheduled" && !a.date) throw new Error("A scheduled job needs a date");
      const client = clientByName(data, a.client);
      const job = { id: id(), date: "", time: "", price: 0, repeatWeeks: 0, notes: "", createdOn: iso(), ...a, client: client.name, clientId: client.id };
      job.address = a.address || client.address;
      if (a.address && !client.address) client.address = a.address;
      settle(data, job);
      data.jobs.push(job);
      return job;
    }),
  update_job: def("Change a job: reschedule, reprice, or move it along (quote, scheduled, done, paid). Finishing a repeating job books the next visit automatically.",
    { id: text("Job id"), ...jobFields }, ["id"], (data, a) => {
      const job = find(data.jobs, a.id, "job");
      const next = { ...job, ...defined(a) };
      settle(data, next);
      Object.assign(job, next);
      if (!next.nextId) delete job.nextId;
      return job;
    }),
  search_records: def("Look up clients and all their jobs, past and future, by any word in the name, address, phone, service or notes.",
    { query: text("Word or phrase; empty lists all clients") }, ["query"], (data, { query }) => {
      const q = query.toLowerCase();
      const hit = (o, keys) => keys.some((k) => String(o[k] ?? "").toLowerCase().includes(q));
      const clients = data.clients.filter((c) => hit(c, ["name", "address", "phone", "email", "notes"]));
      const ids = new Set(clients.map((c) => c.id));
      const jobs = data.jobs.filter((j) => (q && ids.has(j.clientId)) || (q && hit(j, ["client", "address", "service", "notes"])));
      jobs.sort((x, y) => y.date.localeCompare(x.date));
      return { clientCount: clients.length, jobCount: jobs.length, clients: clients.slice(0, 40), jobs: jobs.slice(0, 40) };
    }),

  ...PERSONAL_ACTIONS,

  // Only a person at the screen can delete.
  delete_item: def("Delete", { kind: { type: "string", enum: KINDS }, id: text("id") }, ["kind", "id"], (data, a) => {
    const item = find(data[a.kind], a.id, "item");
    data[a.kind] = data[a.kind].filter((x) => x.id !== a.id);
    return item;
  }, false),
  restore_item: def("Undo a delete", { kind: { type: "string", enum: KINDS }, item: { type: "object" } }, ["kind", "item"], (data, a) => {
    if (typeof a.item.id !== "string" || data[a.kind].some((x) => x.id === a.item.id)) throw new Error("Nothing to restore");
    data[a.kind].push(a.item);
    return a.item;
  }, false),
};

// Models can send malformed arguments, so nothing runs until it matches the schema.
export function validate(schema, args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Arguments must be an object");
  for (const k of schema.required) if (args[k] === undefined) throw new Error(`Missing ${k}`);
  for (const [k, v] of Object.entries(args)) {
    const p = Object.hasOwn(schema.properties, k) ? schema.properties[k] : null;
    if (!p) throw new Error(`Unknown field ${k}`);
    const ok = p.type === "integer" ? Number.isInteger(v)
      : p.type === "number" ? Number.isFinite(v)
      : p.type === "object" ? v && typeof v === "object" && !Array.isArray(v)
      : typeof v === p.type;
    if (!ok) throw new Error(`${k} should be a ${p.type}`);
    if (p.enum && !p.enum.includes(v)) throw new Error(`${k} must be one of ${p.enum.join(", ")}`);
    if (p.maxLength && v.length > p.maxLength) throw new Error(`${k} is too long`);
    if (v < p.minimum || v > p.maximum) throw new Error(`${k} is out of range`);
    if (p.format === "date" && v !== "" && !isRealDate(v)) throw new Error(`${k} must be a real date as YYYY-MM-DD`);
    if (p.format === "time" && v !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Error(`${k} must be HH:MM`);
  }
}

export function runAction(store, name, args, { ai = false, personal = !ai } = {}) {
  const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
  if (!action || (ai && !action.ai) || (action.personal && !personal)) throw new Error(`Unknown action ${name}`);
  validate(action.input_schema, args);
  const result = action.run(store.data, args);
  if (name !== "search_records") store.save();
  return result;
}

// Compact picture of the business that goes along with each message to an assistant.
export function snapshot(data) {
  const today = iso();
  const soon = addDays(today, 14);
  const slim = (o, keys) => Object.fromEntries(keys.filter((k) => o[k]).map((k) => [k, o[k]]));
  const job = (j) => slim(j, ["id", "client", "service", "date", "time", "price", "address", "status", "repeatWeeks", "notes"]);
  const by = (s) => data.jobs.filter((j) => j.status === s).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const sum = (l) => l.reduce((n, j) => n + j.price, 0);
  const paidThisMonth = data.jobs.filter((j) => j.paidOn?.slice(0, 7) === today.slice(0, 7));
  return {
    now: new Date().toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit" }),
    today,
    bookedNext14DaysAndOverdue: by("scheduled").filter((j) => j.date <= soon).slice(0, 60).map(job),
    openQuotes: by("quote").slice(0, 40).map(job),
    doneButNotPaid: by("done").slice(0, 40).map(job),
    money: { owedToUs: sum(by("done")), collectedThisMonth: sum(paidThisMonth), openQuotes: sum(by("quote")) },
    openTasks: data.tasks.filter((t) => !t.done).slice(0, 80).map((t) => slim(t, ["id", "title", "area", "due", "priority", "notes"])),
    clientCount: data.clients.length,
  };
}
