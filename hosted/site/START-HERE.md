# Run Student Manager

Install Node.js 22 or newer, then double-click **Start Student Manager.cmd** on Windows. On another system run `node server.mjs` from this directory. Open http://127.0.0.1:4173 and keep the server window open while you use the app. Choose **Continue without an account** to try the local tools.

## Open on an Android phone

On a trusted Wi-Fi network, double-click **Start for Android.cmd** on the computer. Open the printed address in Chrome on the phone while both devices are connected to the same network. Leave the server window open. If Windows asks about the private-network firewall, allow Node.js for your trusted private network. Rotate the phone at any time.

For GitHub sign-in, register the **phone-visible address** as the OAuth homepage and append `/auth/github/callback` for its callback. Use the credentials for that OAuth app in `.env`. A phone's own `127.0.0.1` points to the phone. For a hosted deployment use HTTPS, set `APP_ORIGIN` to the site's public origin, configure the proxy to forward the original Host header, and set `BIND_HOST` to the listening interface required by the host. Use that same HTTPS origin in GitHub's OAuth settings.

**Continue with GitHub** on the welcome screen opens Skill Orbit directly. **Code Studio → Open learning roadmap** also works for guests. Foundation and roadmap progress and the optional LeetCode link stay in the browser, with separate storage for each GitHub profile and guest. The shared server requires GitHub sign-in for AI requests.

## Study assistant

Revoke the API key shared in chat in your [OpenAI project settings](https://platform.openai.com/api-keys). Create a replacement there. Copy `.env.example` to `.env` beside `server.mjs` and fill in `OPENAI_API_KEY`. Restart the server. Press **Alt + J** (Option + J on a Mac), type a question, and press Enter. Shift + Enter adds a line. Only your chat messages are sent to OpenAI. The local chat clears on reload or app sign-out.

## GitHub

Register a [GitHub OAuth app](https://github.com/settings/applications/new) with homepage `http://127.0.0.1:4173` and authorization callback URL `http://127.0.0.1:4173/auth/github/callback`. Put its client ID and client secret in `.env` and restart. Select **Code → Sign in with GitHub**. GitHub identifies your public profile. Code studio keeps practice entries on this browser. The LeetCode button opens its problem library.

## Existing data

Notes, routines, academic records and the practice log use browser storage. Opening the original HTML at the same address keeps access to data saved there. The local server uses a separate browser storage area from a directly opened file or another hosted copy. You can continue to open `index.html` directly for offline features. The original hosted account and signed-in chat integrations are still available. The standard desktop launcher uses loopback. The Android launcher uses the selected local network interface.

Configuration reference: [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) · [GitHub OAuth web flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).
