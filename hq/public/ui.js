// Small shared tools: building elements, dates and money, talking to the server, forms and notices.
export const $ = (s, from = document) => from.querySelector(s);
export function h(tag, props = {}, ...kids) {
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
export const pad = (n) => String(n).padStart(2, "0");
export const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const asDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = asDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
export const clock = (t) => { if (!t) return "Any time"; const [hh, mm] = t.split(":").map(Number); return `${hh % 12 || 12}${mm ? `:${pad(mm)}` : ""} ${hh < 12 ? "am" : "pm"}`; };
export const total = (jobs) => jobs.reduce((n, j) => n + j.price, 0);
export const bySlot = (a, b) => (a.date + (a.time || "99")).localeCompare(b.date + (b.time || "99"));
export function dayName(s) {
  if (!s) return "No date";
  const gap = Math.round((asDate(s) - asDate(iso())) / 864e5);
  if (gap === 0) return "Today";
  if (gap === 1) return "Tomorrow";
  if (gap === -1) return "Yesterday";
  const near = gap > 1 && gap < 7;
  return asDate(s).toLocaleDateString("en-US", near ? { weekday: "long" } : { weekday: "short", month: "short", day: "numeric" });
}
export const inSentence = (s) => dayName(s).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
export const mapsUrl = (stops) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stops.at(-1))}${stops.length > 1 ? `&waypoints=${stops.slice(0, -1).map(encodeURIComponent).join("%7C")}` : ""}`;

export async function post(path, body) {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
export const act = async (name, args) => (await post("action", { name, args })).result;
/** Runs something and shows the reason if it fails, so nothing fails silently. */
export const attempt = (work) => work().catch((e) => toast(e.message === "Failed to fetch" ? "HQ isn't running. Close this window and start it again." : e.message));

export function toast(text, action, run) {
  const t = h(".toast", {}, h("span", {}, text), action && h("button", { onclick: () => { t.remove(); attempt(async () => run()); } }, action));
  $("#toasts").append(t);
  while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
  setTimeout(() => t.remove(), action ? 9000 : 6000);
}

export const field = (label, input) => h("label.f", {}, label, input);
export const check = (name, label, checked) => h("label.c", {}, h("input", { type: "checkbox", name, checked }), h("span", {}, label));
export const pickOne = (name, options, value) => h("select", { name }, options.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)));

export function openForm(title, body, onsave, { extra, save = "Save" } = {}) {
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

