// "Connect Instagram" page using the Instagram API with Unified Login.
// Needs Node.js 20.6 or newer. No packages to install.
// Run: node --env-file=.env server.js
const http = require("node:http");
const crypto = require("node:crypto");

const { META_APP_ID, META_APP_SECRET, CONFIG_ID, PORT = 3000 } = process.env;

// Render gives the app its public address, so REDIRECT_URI is optional there.
const REDIRECT_URI =
  process.env.REDIRECT_URI ||
  (process.env.RENDER_EXTERNAL_URL && `${process.env.RENDER_EXTERNAL_URL}/callback`);

// Start even when values are missing, so the hosting address can be created first.
const missing = Object.entries({ META_APP_ID, META_APP_SECRET, CONFIG_ID, REDIRECT_URI })
  .filter(([, value]) => !value)
  .map(([name]) => name);
if (missing.length) console.warn(`Setup not finished. Missing: ${missing.join(", ")}`);

const GRAPH = "https://graph.facebook.com/v26.0";
const CALLBACK_PATH = REDIRECT_URI ? new URL(REDIRECT_URI).pathname : "/callback";

// TODO: replace with your database. Encrypt the tokens there.
// This memory store is emptied every time the server restarts.
const connections = new Map();

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function sendPage(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    ...headers,
  });
  res.end(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect your Instagram account</title>
<style>
  body { margin: 0; font: 17px/1.5 system-ui, sans-serif; background: #f3f6f5; color: #132a2b; }
  main { max-width: 420px; margin: 12vh auto; padding: 28px; background: #fff; border-radius: 14px; }
  h1 { font-size: 24px; margin-top: 0; }
  a.button { display: block; text-align: center; padding: 13px; border-radius: 8px;
             background: #0b6e69; color: #fff; text-decoration: none; font-weight: 600; }
</style>
</head>
<body><main>${body}</main></body>
</html>`);
}

const tryAgain = '<a class="button" href="/connect">Try again</a>';

// Calls Meta. Never log the URL: it can hold your app secret or a token.
async function getJson(path, params) {
  const response = await fetch(`${GRAPH}${path}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || `Meta returned status ${response.status}`);
  }
  return data;
}

function showHome(res) {
  sendPage(res, 200, `
    <h1>Connect your Instagram account</h1>
    <p>You need an Instagram Business or Creator account.</p>
    <p>You will log in on Meta's own page. This app never sees your password.</p>
    <a class="button" href="/connect">Connect Instagram</a>`);
}

// Step 1: send the user to Meta to log in.
function startLogin(res) {
  // "state" proves the reply belongs to the login that this browser started.
  const state = crypto.randomBytes(16).toString("hex");
  const query = new URLSearchParams({
    client_id: META_APP_ID,
    config_id: CONFIG_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    prompt: "login", // shows both Facebook and Instagram login
    state,
  });
  res.writeHead(302, {
    Location: `https://www.facebook.com/dialog/oauth?${query}`,
    "Set-Cookie": `state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
  });
  res.end();
}

// Step 2: Meta sends the user back with a code.
async function finishLogin(req, res, url) {
  const savedState = /(?:^|;\s*)state=([a-f0-9]+)/.exec(req.headers.cookie || "")?.[1];
  const clearCookie = { "Set-Cookie": "state=; HttpOnly; Secure; Path=/; Max-Age=0" };

  if (!savedState || url.searchParams.get("state") !== savedState) {
    return sendPage(res, 400, `<h1>Login expired</h1><p>Please start again.</p>${tryAgain}`, clearCookie);
  }
  const code = url.searchParams.get("code");
  if (!code) {
    return sendPage(res, 200, `<h1>Not connected</h1><p>The login was cancelled.</p>${tryAgain}`, clearCookie);
  }

  // Step 3: swap the code for a token. This happens only on the server.
  const { access_token: token } = await getJson("/oauth/access_token", {
    client_id: META_APP_ID,
    client_secret: META_APP_SECRET,
    redirect_uri: REDIRECT_URI,
    code,
  });

  // Step 4: find which Instagram accounts the user shared.
  const { data: accounts = [] } = await getJson("/me/assigned_instagram_accounts", {
    fields: "id,username",
    access_token: token,
  });
  if (!accounts.length) {
    return sendPage(res, 200, `<h1>No account found</h1><p>Choose an Instagram account during login.</p>${tryAgain}`, clearCookie);
  }

  // TODO: also save which user of YOUR app owns this connection.
  for (const account of accounts) {
    connections.set(account.id, { username: account.username, token, configId: CONFIG_ID });
  }

  const list = accounts.map((a) => `<li>@${escapeHtml(a.username)}</li>`).join("");
  sendPage(res, 200, `<h1>Connected</h1><ul>${list}</ul>`, clearCookie);
}

http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (missing.length) {
        // Shows names and the redirect address only, never secret values.
        return sendPage(res, 200, `<h1>Setup not finished</h1>
          <p>Add these settings: ${escapeHtml(missing.join(", "))}</p>
          <p>Redirect URL for Meta: ${escapeHtml(REDIRECT_URI || "not set")}</p>`);
      }
      if (req.method === "GET" && url.pathname === "/") return showHome(res);
      if (req.method === "GET" && url.pathname === "/connect") return startLogin(res);
      if (req.method === "GET" && url.pathname === CALLBACK_PATH) return await finishLogin(req, res, url);
      sendPage(res, 404, "<h1>Page not found</h1>");
    } catch (error) {
      console.error("Connection failed:", error.message);
      sendPage(res, 500, `<h1>Something went wrong</h1><p>Your account was not connected.</p>${tryAgain}`);
    }
  })
  .listen(PORT, () => console.log(`Server is running on port ${PORT}`));
