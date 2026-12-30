// Lets paired phones in. A short code, shown only on the computer, is swapped for a long secret kept by the phone.
import crypto from "node:crypto";
import os from "node:os";
import qrcode from "qrcode-generator";
import { iso } from "./dates.js";

const CODE_LIFE = 10 * 60 * 1000;
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // nothing that looks like something else
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function homeAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter((n) => n.family === "IPv4" && !n.internal).map((n) => n.address)
    // Real home networks first; virtual adapters tend to use the others.
    .sort((a, b) => Number(b.startsWith("192.168.")) - Number(a.startsWith("192.168.")));
}

export class Phones {
  #code = null;
  constructor(store) { this.store = store; }
  get settings() { return this.store.settings.phone; }

  newCode() {
    const value = Array.from({ length: 8 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join("");
    this.#code = { value, until: Date.now() + CODE_LIFE, tries: 0 };
    return value;
  }

  pair(given, userAgent = "") {
    const c = this.#code;
    const clean = String(given).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!c || Date.now() > c.until) throw new Error("That code has run out. Make a new one on your computer.");
    if (!same(hash(clean), hash(c.value))) {
      if (++c.tries >= 8) this.#code = null; // stops guessing
      throw new Error("That code doesn't match. Check it on your computer.");
    }
    const secret = crypto.randomBytes(32).toString("hex");
    const name = /iPhone/.test(userAgent) ? "iPhone" : /iPad/.test(userAgent) ? "iPad" : /Android/.test(userAgent) ? "Android phone" : "Another device";
    this.settings.devices.push({ id: crypto.randomBytes(5).toString("hex"), name, addedOn: iso(), hash: hash(secret) });
    this.store.saveSettings();
    return secret;
  }

  device(cookieHeader = "") {
    const secret = /(?:^|;\s*)hq_phone=([a-f0-9]{64})(?:;|$)/.exec(cookieHeader)?.[1];
    return secret && this.settings.devices.find((d) => same(d.hash, hash(secret)));
  }

  forget(id) {
    this.settings.devices = this.settings.devices.filter((d) => d.id !== id);
    this.store.saveSettings();
  }
}

export function qrRows(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (q.isDark(y, x) ? "1" : "0")).join(""));
}
