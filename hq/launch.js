// Starts HQ and opens it in its own window. Closing the window shuts everything down.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer, PORT } from "./server.js";

const url = `http://127.0.0.1:${PORT}`;
const env = process.env;

function findBrowser() {
  const inApps = (p) => ["/Applications", path.join(os.homedir(), "Applications")].map((d) => path.join(d, p));
  const win = (p) => [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, p));
  const options = {
    win32: [...win("Microsoft\\Edge\\Application\\msedge.exe"), ...win("Google\\Chrome\\Application\\chrome.exe")],
    darwin: [...inApps("Google Chrome.app/Contents/MacOS/Google Chrome"), ...inApps("Microsoft Edge.app/Contents/MacOS/Microsoft Edge")],
    linux: ["/usr/bin/google-chrome", "/usr/bin/microsoft-edge", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  };
  return (options[process.platform] ?? []).find((p) => fs.existsSync(p));
}

function openWindow() {
  const browser = findBrowser();
  if (!browser) {
    console.log(`\nHQ is running. Open this in Chrome or Edge (needed for voice):\n\n   ${url}\n`);
    return;
  }
  spawn(browser, [
    `--app=${url}`,
    `--user-data-dir=${path.join(env.HQ_DATA || path.join(os.homedir(), ".hq"), "window")}`, // own window, own microphone permission
    "--autoplay-policy=no-user-gesture-required", // lets Jarvis greet you without a click
    "--no-first-run", "--no-default-browser-check", "--start-maximized",
  ], { detached: true, stdio: "ignore" }).unref();
}

const server = createServer({ onIdle: () => process.exit(0) });
server.on("error", async (e) => {
  if (e.code !== "EADDRINUSE") throw e;
  const other = await fetch(`${url}/api/ping`).then((r) => r.json()).catch(() => null);
  if (other?.app === "hq") return openWindow();
  console.error(`Another program is using port ${PORT}. Close it, or set HQ_PORT to a different number.`);
  process.exitCode = 1;
});
server.listen(PORT, "127.0.0.1", openWindow);
