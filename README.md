# JARVIS

JARVIS is Yash Raj's voice-enabled AI assistant. This repository keeps the existing Vercel chat site at its original root paths and adds the browser extension, Desktop app, shared schemas, and command grammar as workspaces.

## Repository layout

- `index.html` and `api/chat.js`: the existing Vercel chat site and streaming API.
- `apps/extension`: the Chromium extension, built with WXT and TypeScript.
- `apps/desktop`: the existing Python Desktop companion.
- `packages/grammar`: the instant command parser, spoken-word normalizer, fuzzy matcher, splitter, and golden tests.
- `packages/schema`: PageModel, Action, and bridge JSON Schemas with TypeScript contracts.

## Build and verify

Requires Node.js 22.13 or newer.

```sh
npm ci
npm run check
```

`npm run check` runs type checks, grammar/schema tests, and a Chromium extension build. To load the extension, open `apps/extension/.output/chrome-mv3/` from `chrome://extensions` with Developer mode enabled. Run `npm run package:extension` to refresh the root `jarvis-extension.zip` download and `npm run package:desktop` to refresh `JARVIS-Desktop.zip`.

WXT is the extension build tool; Vitest runs the golden tests; Ajv validates the shared JSON Schemas. Their versions are pinned in the workspace lockfile.

## Website deployment

Import this repository into Vercel with Framework set to **Other**. Keep the repository root as the project root and set provider secrets in Vercel's server environment: `NVIDIA_API_KEY` is required for public NVIDIA chat; `OPENROUTER_API_KEY` and `ANTHROPIC_API_KEY` are optional. Visitors can use NVIDIA without a JARVIS token. Set `JARVIS_ACCESS_TOKEN` to protect Anthropic and OpenRouter, then share it only with users you trust; never put provider API keys in browser storage, Desktop config, or source files. The static site and `/api/chat` remain at their existing paths.

The responsive, installable website includes Chat/Code/Translate/Research modes, provider/model selection, Quick/Balanced/Deep response power, microphone dictation, language selection, searchable chat history, conversation export, and file attachments. Use the always-visible **Install** button on laptop or phone; it opens the browser's install prompt when available and otherwise shows the device-specific Add to Home Screen or install steps. Phone layout uses a full-screen chat, safe-area spacing, touch-sized controls, and a horizontally scrollable settings strip. On shared devices, create up to eight local chat profiles; each keeps its own chats, drafts, memory, preferences, theme, and provider access token. Profiles remain in that browser and do not sync or create secure online accounts; anyone using the browser can switch between them. Choose multiple files or select a folder, which JARVIS packages locally as a ZIP preserving relative paths and skips unsupported file types. Research mode uses Anthropic's live web search and returns source links; Anthropic charges separately for searches. Chat memory is saved locally in each browser, can be exported/imported, and relevant notes are sent to the selected AI provider as reference context. It does not train the provider's model or write to a Claude account. Chats can be pinned, renamed, duplicated, and backed up to or restored from JSON. Unsent drafts recover per chat, responses can be stopped, and keyboard shortcuts speed up common actions. Code mode works from supplied project files and can return complete changed files for the website's ZIP export. Translation mode honors the selected output language. Provider model lists are fetched by the server; keys stay server-side. It accepts common text/code formats, PDF, DOCX, PPTX, XLSX, ZIP, and PNG/JPG/WebP/GIF images (up to eight attachments and 3.3 MB combined). PDF, Word, PowerPoint, Excel, and ZIP contents are extracted by the API; images are sent to the selected provider. Vercel Functions cap request bodies at 4.5 MB, so the base64 request remains below that limit. File bytes stay in the current browser tab's memory and are not written into saved chat history or backups. Reattach files after reloading the page.

The website has no floating Pip overlay and works on phones as an installable home-screen app; desktop Chrome extensions do not install in Chrome for Android. The desktop extension is a separate product, with Pip as its draggable launcher: click it or press Alt+J to open voice, chat, and page controls. Common actions and camera clicks run locally; complex multi-step requests call the extension's API. JARVIS can click page controls and custom elements by spoken label, CSS selector, screen region, or hand cursor. The browser retains native restrictions on protected pages. The extension is preconnected to the deployed JARVIS API. The popup shows the active site and can send a natural-language request directly to it; Open JARVIS launches Pip and injects into the current site when Chrome is set to “On click”. Choose Site access -> On all sites for automatic access across websites. Its hand-controls side panel supports left click, page context click, double-click, V-sign scroll, pinch-drag scrolling, and an air keyboard. JARVIS Desktop uses OS-level pointer and keyboard input to control normal apps across the laptop. Both process camera frames on-device and include pause/stop controls. The desktop app keeps PyAutoGUI’s corner failsafe enabled; Windows secure desktop surfaces remain protected. If Chrome blocks the side-panel camera prompt, use its full-page camera permission setup. Hand controls require Chrome 116 or newer. In the extension popup, choose the language you speak for speech recognition, choose a reply/translation language, and select a system voice. Smart browser tasks use a dedicated planning request before page actions, and spoken commands wait for final recognition results before acting.

The installable website has opt-in **Share screen** and **Camera** controls with live local previews. It sends one compressed still image with each AI chat request; it does not record or save video. In the camera preview, add or drag a label above your head, or say “put Yash above my head” / “remove camera label”. Browser support and screen-selection options vary by device. The PWA can interpret shared images and make local preview changes, but browser and mobile security prevent it from clicking outside its own page. For direct screen-wide laptop actions, run the JARVIS Desktop companion. New profiles default to Quick responses; existing saved response settings are preserved.

The Desktop Pip window now embeds the live Virtual Reality camera preview. With Camera AI enabled, current camera frames are shared for visual requests, and JARVIS can add or clear a face label in that preview. The extension sends requests directly to /api/chat; model selection and fallback now happen at the server, removing a redundant model-catalog request that could delay or fail a task. Its saved screen-awareness setting is read correctly by the service worker.

Use voice conversation mode to say “add a blue label saying Yash above my head” in the website camera preview or Desktop Virtual Reality preview. Say “put a red label saying Review at top left of the screen” to label the Desktop screen, the extension's current page, or the website's shared screen preview. Desktop and extension labels disappear after 15 seconds. Say “clear screen annotations” to remove a label sooner. The website can only draw inside its own preview.

## Improve JARVIS

**Automatic interface refinement:** On Vercel, the build generates the mobile preview stylesheet at its readability targets. Desktop automatically adjusts its generated status and compact text sizes on startup, at most once per day, with backups under `~/JARVIS/refinement/`. If Desktop runs from a Git checkout with Node.js installed, it also refines the generated mobile stylesheet locally, at most once per day, keeping backups under `.jarvis-proposals/automatic/`. Each cycle stops at its readability targets and skips manually edited generated files. Local changes do not push or deploy themselves. This cycle adjusts interface sizes and spacing; it does not rewrite arbitrary application logic.

**Automatic code improvement:** When Desktop runs from the source checkout with Node.js, npm and Git available, it can ask the configured JARVIS chat service to improve `assets/jarvis-mobile.css` once per week. It sends that stylesheet to the service, checks the proposed CSS and runs `npm run check`. If checks pass it commits only that file locally; otherwise it restores the original. Backups and attempt history are in `.jarvis-proposals/automatic-code/`. It skips files with pending changes and does not push commits. Set `JARVIS_CHAT_URL` and, if needed, `JARVIS_ACCESS_TOKEN` in the environment to use a different service. The standalone app and hosted website cannot edit the source checkout.

Open **Improve JARVIS** in the website sidebar or command menu. Choose an interface file and optionally describe a goal; JARVIS can also propose one improvement itself. The selected source and goal are sent to the current chat provider. Review the current and proposed versions, then download the proposal JSON.

In your local repository, run `npm run improve -- review <proposal.json>` to see the diff, then `npm run improve -- apply <proposal.json>` to write it. A proposal only applies if the original file still matches. Run `npm run check`, review the changes, and commit and deploy them when ready. The hosted site cannot edit or deploy the repository itself.

For local Desktop voice files, run `npm run improve -- list` to see supported targets, then `npm run improve -- propose apps/desktop/jarvis_desktop/ears.py "Improve speech turnaround"`. The command sends that file to the JARVIS chat service and saves a proposal under `.jarvis-proposals/`. Use the same review and apply commands. Python must be available to apply Python proposals; rebuild the Desktop ZIP after changing Desktop code.

## Desktop app

Follow [the Desktop README](apps/desktop/README.txt) for Windows or macOS/Linux setup. The Desktop app keeps its existing Python version guards and speech-engine fallback rules.

## Current milestone

The current build keeps the root Vercel site compatible while adding project-file code workflows, larger bounded attachments, searchable/exportable chats, a Codex-inspired extension and desktop companion, and opt-in webcam hand controls. The original workspace architecture and milestone notes are in [docs/foundation.md](docs/foundation.md).
