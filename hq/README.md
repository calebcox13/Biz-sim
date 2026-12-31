# HQ

One window for running a window cleaning business, with a Personal section for bills, money, goals, fitness and to-dos.
A talking robot (Jarvis) sits in the middle, and your own bot has its own screen.

## Start it

- **Windows:** double-click `Start HQ.bat`. To get a desktop icon, run `Add Desktop Shortcut.bat` once.
- **Mac:** double-click `Start HQ.command`. If macOS blocks it, right-click it and choose Open.

The first start takes a minute to set up and needs Node.js 22 or newer (Windows will offer to install it).
HQ opens in its own Edge or Chrome window. Close the window and it shuts down (unless phone access is on).

## Connect a brain

Press **Connect Jarvis** and pick Claude, OpenAI, Grok, Gemini, OpenClaw/Clawdbot, Ollama, or any
service that speaks the OpenAI chat format. Once connected, it greets you out loud each time you open HQ.
Connect your bot the same way from its own screen.

**Grok, two ways:**

- **Grok (chats inside HQ)** uses an xAI key. You talk and get answers in HQ, and it can update your board.
- **Grok Bot (webhook)** starts your bot in xAI's Grok Bot app. Ask the bot to add a webhook trigger to a routine,
  then copy that routine's address and key into HQ. It is one-way: answers appear in the Grok Bot app.

For OpenClaw/Clawdbot, set `gateway.http.endpoints.chatCompletions.enabled` to `true` in its config,
restart it, and use your gateway token as the key.

## The link version

HQ also runs as a private page on claude.ai, with nothing to install. It has the same screens, saves to your Claude
account, and Jarvis runs on that account without a key. It keeps its own records, separate from the computer version,
and it can't reach Grok Bot or other AI services.

To rebuild it, publish the files in `hosted/files.json` (served path, then source path) and declare `db`, `user`,
`sample`, `speech` and `ui` (`claims: "all"`). `hosted/link.js` replaces `public/link.js`; everything else is shared.

## On your phone

The phone version is the same HQ with a layout made for phones. Your computer has to be on and awake with HQ running.

1. On the computer: **Settings, HQ on your phone**, switch it on. If Windows asks, allow it on private networks.
2. Press **Pair a phone at home** and scan the code with the phone on the same Wi-Fi.
3. Use Share, Add to Home Screen to keep it as an app.

The home connection is not encrypted, so only use it on Wi-Fi you trust. To use HQ on the road, and to talk to Jarvis
from the phone, install [Tailscale](https://tailscale.com) on both devices, run `tailscale serve --bg 4748` on the
computer, paste the `https://....ts.net` address into Settings, and pair again with that code.
AI keys, connections and pairing can only be changed on the computer. Remove a lost phone in Settings.

## Shortcuts

| Key | Does |
| --- | --- |
| Space | Talk, or stop |
| Ctrl/⌘ K | Type to Jarvis |
| N | New job or quote |
| 1 to 7 | Switch screens |
| Esc | Stop talking |

## Your data

Everything lives in the `.hq` folder in your home folder: `data.json`, 14 daily backups, and `settings.json`.
Your AI keys are in `settings.json` as plain text, readable only by your user account, so don't share that file.
HQ only answers this computer, plus any phones you pair.

## For developers

`npm test` runs the tests. `npm run serve` starts the server without opening a window.
`HQ_DATA`, `HQ_PORT` and `HQ_PHONE_PORT` override the data folder and ports (4747, and 4748 for phones).

- `lib/actions.js`: every change to the data, shared by the screen, Jarvis and the bot
- `lib/personal.js`: bills, money, goals and fitness
- `lib/phone.js`: pairing
- `lib/brain.js`: talks to the connected AI
- `server.js`: local server; `launch.js`: opens the window
- `public/`: the interface, no build step
