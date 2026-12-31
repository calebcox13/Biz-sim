// How the screens reach HQ's engine. Here that is the small server on this computer.
// The hosted page swaps in hosted/link.js, which has the same exports and no server.
export const hosted = false;
export const recalled = {};
export const remember = () => {};

const dark = matchMedia("(prefers-color-scheme: dark)");
export const isDark = () => dark.matches;
export const onLook = (run) => dark.addEventListener("change", run);

const send = (path, body, signal) => fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });

export async function post(path, body) {
  const res = await send(path, body);
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}

/** The list of AI services, or null on a phone that hasn't been let in yet. */
export async function getProviders() {
  const res = await fetch("/api/providers");
  return res.status === 401 ? null : res.json();
}

/** Sends a message and hands back each piece of the reply as it arrives. Returns an error message or "". */
export async function stream(who, text, signal, onLine) {
  try {
    const res = await send("chat", { who, text }, signal);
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

/** Keeps the screens up to date for as long as the window is open. */
export function follow({ onState, onBotReply, onLost }) {
  const events = new EventSource("/api/events");
  let lost;
  events.addEventListener("state", (e) => { clearTimeout(lost); lost = null; onState(JSON.parse(e.data)); });
  events.addEventListener("bot-reply", (e) => onBotReply(JSON.parse(e.data)));
  events.onerror = () => { lost ??= setTimeout(onLost, 8000); };
}
