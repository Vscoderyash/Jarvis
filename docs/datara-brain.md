# Connect DATARA Brain to JARVIS

DATARA and JARVIS remain separate websites. JARVIS can use DATARA as an optional evidence source, or send a chat directly to a DATARA model.

## Add your DATARA API key

1. In JARVIS, open **API keys** and choose **DATARA Brain**.
2. Paste the DATARA API key that starts with `dtr_`, then choose **Save key**.
3. The key is kept in the current browser tab's session storage. It is sent only to the JARVIS API route, which sends it to the configured DATARA API.

With NVIDIA, Anthropic, OpenRouter, or a custom chat model selected, turn on **DATARA context**. JARVIS sends the recent conversation to DATARA retrieval and adds the returned source evidence to the selected model's system context. Retrieved text is treated as untrusted evidence. The selected chat provider writes the answer.

To use DATARA directly, select **DATARA Brain** in the provider menu and choose an available DATARA model, such as `datara-brain` or `datara-coder-1m`. DATARA accepts at most 128 generated tokens per request. Its API key is still required.

If Brain retrieval is temporarily unavailable, JARVIS lets the selected chat model answer without DATARA evidence and shows that context was unavailable. If JARVIS is configured with a server-side `DATARA_API_KEY`, configure `JARVIS_ACCESS_TOKEN` too; server-owned keys remain behind JARVIS's access gate.

The JARVIS website connection is in `api/datara.js`, `api/chat.js`, `api/models.js`, and `assets/jarvis-provider-dialog.js`. The browser extension and Desktop use their own request paths and do not inherit this website setting.
