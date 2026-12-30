import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { iso } from "./dates.js";

const DATA_DEFAULTS = () => ({ clients: [], jobs: [], tasks: [], bills: [], money: [], goals: [], habits: [], chat: { jarvis: [], bot: [] } });
const connection = (name) => ({ name, provider: "", baseUrl: "", model: "", key: "", tools: true });
const SETTINGS_DEFAULTS = () => ({
  businessName: "", ownerName: "", theme: "auto",
  voice: { speak: true, autoListen: true, handsFree: false, voiceName: "", rate: 1.05 },
  jarvis: connection("Jarvis"),
  bot: connection("Grok Bot"),
  sharePersonal: true, // lets Jarvis (never the bot) see bills, money, goals and fitness
  phone: { enabled: false, address: "", devices: [] },
  botToken: crypto.randomBytes(24).toString("hex"),
});

function writeAtomic(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export class Store {
  constructor(dir = process.env.HQ_DATA || path.join(os.homedir(), ".hq")) {
    this.dir = dir;
    this.backups = path.join(dir, "backups");
    fs.mkdirSync(this.backups, { recursive: true, mode: 0o700 });
    this.dataFile = path.join(dir, "data.json");
    this.settingsFile = path.join(dir, "settings.json");
    this.data = { ...DATA_DEFAULTS(), ...this.#read(this.dataFile, true) };
    const saved = this.#read(this.settingsFile, false) ?? {};
    const base = SETTINGS_DEFAULTS();
    this.settings = {
      ...base, ...saved,
      voice: { ...base.voice, ...saved.voice },
      jarvis: { ...base.jarvis, ...saved.jarvis },
      bot: { ...base.bot, ...saved.bot },
      phone: { ...base.phone, ...saved.phone },
    };
    // The first version shipped with a placeholder name.
    if (this.settings.bot.name === "Crockpot") this.settings.bot.name = "Grok Bot";
    // Work that was in flight when the app closed will never report back.
    for (const t of this.data.tasks) {
      if (t.handoff?.status === "working") t.handoff = { status: "failed", reply: "HQ was closed before the reply came back." };
    }
    this.saveSettings();
  }

  // A damaged file is set aside, never overwritten; business data then falls back to the newest good backup.
  #read(file, useBackups) {
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      fs.renameSync(file, `${file}.damaged-${Date.now()}`);
      if (!useBackups) return null;
      for (const name of fs.readdirSync(this.backups).sort().reverse()) {
        try { return JSON.parse(fs.readFileSync(path.join(this.backups, name), "utf8")); } catch { /* try an older one */ }
      }
      return null;
    }
  }

  save() {
    const today = path.join(this.backups, `data-${iso()}.json`);
    if (!fs.existsSync(today) && fs.existsSync(this.dataFile)) {
      fs.copyFileSync(this.dataFile, today);
      const all = fs.readdirSync(this.backups).sort();
      for (const old of all.slice(0, -14)) fs.unlinkSync(path.join(this.backups, old));
    }
    writeAtomic(this.dataFile, this.data);
  }

  saveSettings() { writeAtomic(this.settingsFile, this.settings); }

  // What the window is allowed to see: everything except the secret keys themselves.
  // A phone sees less still: no bot token and no list of paired devices.
  publicSettings(remote = false) {
    const hide = ({ key, ...c }) => ({ ...c, hasKey: Boolean(key) });
    const { botToken, phone, ...rest } = this.settings;
    const shown = { ...rest, jarvis: hide(rest.jarvis), bot: hide(rest.bot) };
    if (remote) return shown;
    return { ...shown, botToken, phone: { ...phone, devices: phone.devices.map(({ id, name, addedOn }) => ({ id, name, addedOn })) } };
  }

  updateSettings(patch) {
    const s = this.settings;
    const str = (v, max = 300) => String(v).trim().slice(0, max);
    for (const k of ["businessName", "ownerName"]) if (k in patch) s[k] = str(patch[k], 80);
    if (["auto", "day", "night"].includes(patch.theme)) s.theme = patch.theme;
    if ("sharePersonal" in patch) s.sharePersonal = Boolean(patch.sharePersonal);
    if (patch.voice) {
      for (const k of ["speak", "autoListen", "handsFree"]) if (k in patch.voice) s.voice[k] = Boolean(patch.voice[k]);
      if ("voiceName" in patch.voice) s.voice.voiceName = str(patch.voice.voiceName);
      if ("rate" in patch.voice) s.voice.rate = Math.min(1.6, Math.max(0.7, Number(patch.voice.rate) || 1));
    }
    for (const who of ["jarvis", "bot"]) {
      const p = patch[who];
      if (!p) continue;
      const c = s[who];
      const before = `${c.provider}|${c.baseUrl}`;
      for (const k of ["provider", "baseUrl", "model"]) if (k in p) c[k] = str(p[k]);
      if (p.name) c.name = str(p.name, 40) || c.name;
      if ("tools" in p) c.tools = Boolean(p.tools);
      // A saved key only ever goes to the service it was entered for.
      if (`${c.provider}|${c.baseUrl}` !== before) c.key = "";
      if (p.key) c.key = str(p.key, 1000);
    }
    this.saveSettings();
  }
}
