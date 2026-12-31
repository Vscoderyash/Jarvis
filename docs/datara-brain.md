# Connect DATARA to JARVIS

DATARA and JARVIS remain separate websites. Choose the model and generation settings on DATARA, then chat with that DATARA model in JARVIS.

## Connect once per browser tab

1. Open DATARA's **Connect an app** page at `/claude`.
2. Create a DATARA key or connect an existing `dtr_` key on that page.
3. Choose a deployed DATARA model, maximum reply tokens, and temperature.
4. Select **Connect JARVIS chat**. DATARA creates a random one-time code valid for two minutes and sends it to the JARVIS tab with `postMessage`; the permanent key is not sent to JARVIS or put in a URL.
5. JARVIS exchanges the code with DATARA's server. DATARA returns a scoped `dta_` connection token, valid for eight hours, together with the selected model and generation settings. JARVIS keeps the token in that browser tab's session storage and the selected settings as profile UI state.

Use JARVIS's model menu to chat. To change the DATARA model or generation settings, make the change on DATARA and select **Connect JARVIS chat** again. DATARA currently returns complete JSON responses rather than token-by-token streams. JARVIS forwards each completed answer to its chat view. The DATARA API caps output at 128 tokens.

The temporary connection token can call DATARA chat completions only for the model, token limit, and temperature selected on DATARA, and check its own connection status. It cannot access personal collections, key management, or MCP tools. On DATARA, select **Revoke JARVIS access** to invalidate every active connection token. Rotating or revoking the permanent DATARA key also invalidates them. Disconnecting from JARVIS removes the token from that browser tab; it remains valid until DATARA revokes it or its eight-hour expiry.

JARVIS accepts the one-time code only from `https://datara-xi.vercel.app` and rate limits code exchange. DATARA validates and enforces the model settings bound to the connection. DATARA stores only hashes of connection codes and tokens. The optional server-side `DATARA_API_KEY` setting remains available for a private JARVIS deployment and still requires `JARVIS_ACCESS_TOKEN`. The browser extension and Desktop use separate request paths and do not inherit this website connection.
