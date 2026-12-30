# HQ

One window for running a window cleaning business, with room for personal to-dos.
A talking robot (Jarvis) sits in the middle, and your own bot has its own screen.

## Start it

- **Windows:** double-click `Start HQ.bat`. To get a desktop icon, run `Add Desktop Shortcut.bat` once.
- **Mac:** double-click `Start HQ.command`. If macOS blocks it, right-click it and choose Open.

The first start takes a minute to set up and needs Node.js 22 or newer (Windows will offer to install it).
HQ opens in its own Edge or Chrome window. Close the window and it shuts down.

## Connect a brain

Press **Connect Jarvis** and pick Claude, OpenAI, Grok, Gemini, OpenClaw/Clawdbot, Ollama, or any
service that speaks the OpenAI chat format. Once connected, it greets you out loud each time you open HQ.
Connect your bot the same way from its own screen.

For OpenClaw/Clawdbot, set `gateway.http.endpoints.chatCompletions.enabled` to `true` in its config,
restart it, and use your gateway token as the key.

## Shortcuts

| Key | Does |
| --- | --- |
| Space | Talk, or stop |
| Ctrl/⌘ K | Type to Jarvis |
| N | New job or quote |
| 1 to 6 | Switch screens |
| Esc | Stop talking |

## Your data

Everything lives in the `.hq` folder in your home folder: `data.json`, 14 daily backups, and `settings.json`.
Your AI keys are in `settings.json` as plain text, readable only by your user account, so don't share that file.
HQ only answers requests from this computer.

## For developers

`npm test` runs the tests. `npm run serve` starts the server without opening a window.
`HQ_DATA` and `HQ_PORT` override the data folder and port (4747).

- `lib/actions.js`: every change to the data, shared by the screen, Jarvis and the bot
- `lib/brain.js`: talks to the connected AI
- `server.js`: local server; `launch.js`: opens the window
- `public/`: the interface, no build step
