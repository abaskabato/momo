// The setup page. Everything happens in this browser. The site's operator
// may have pre-filled the AI and a shared Telegram bot on the server; the
// page only asks for what's missing. Any key typed here is checked with the
// company that issued it and written into the downloaded installer, never
// sent to this site.
const PROVIDERS = [
  { id: "gemini", label: "Google Gemini", detect: /^AIza/, keyEnv: "GEMINI_API_KEY", model: "gemini-flash-lite-latest", // Flash-Lite: the free tier allows Flash only 20 requests a day, one errand
    keyUrl: "https://aistudio.google.com/apikey",
    check: (k) => fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(k)}`) },
  { id: "anthropic", label: "Anthropic Claude", detect: /^sk-ant-/, keyEnv: "ANTHROPIC_API_KEY", model: "claude-opus-5-5", keyUrl: "https://console.anthropic.com/settings/keys",
    check: (k) => fetch("https://api.anthropic.com/v1/models", { headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } }) },
  { id: "openai", label: "OpenAI", detect: /^sk-(?!ant-|or-)/, keyEnv: "OPENAI_API_KEY", model: "gpt-4o", keyUrl: "https://platform.openai.com/api-keys",
    check: (k) => fetch("https://api.openai.com/v1/models", { headers: { authorization: `Bearer ${k}` } }) },
  { id: "openrouter", label: "OpenRouter", detect: /^sk-or-/, keyEnv: "OPENROUTER_API_KEY", model: "openai/gpt-4o", keyUrl: "https://openrouter.ai/keys",
    check: (k) => fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${k}` } }) },
  { id: "groq", label: "Groq", detect: /^gsk_/, keyEnv: "GROQ_API_KEY", model: "openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys",
    check: (k) => fetch("https://api.groq.com/openai/v1/models", { headers: { authorization: `Bearer ${k}` } }) },
  // A model on the owner's own computer (or one they reach through an SSH tunnel). No key.
  { id: "ollama", label: "Ollama", model: "auto", url: "http://127.0.0.1:11434/v1", port: 11434, local: true },
  { id: "llamacpp", label: "llama.cpp", model: "default", url: "http://127.0.0.1:8080/v1", port: 8080, local: true }, // serves one model, whatever it's called // auto: Momo picks a Gemma 4 size for the computer and downloads it,
];

const $ = (id) => document.getElementById(id);
const say = (el, text, cls = "") => { el.textContent = text; el.className = `note ${cls}`; };
const origin = location.origin;
const BOT_TOKEN = /^\d+:[\w-]{30,}$/;

// What the operator pre-filled. Without it, the page asks for everything.
let config = { model: null, bot: null };
const ready = fetch("/api/config", { cache: "no-store" }).then((r) => (r.ok ? r.json() : config)).then((c) => (config = c)).catch(() => config).finally(() => {
  $("s-model").hidden = !!config.model;
  $("s-bot").hidden = !!(config.bot || config.imessage);
  // Phone calls come with the site: no key to paste.
  $("calls-own").hidden = !!config.calls;
  $("calls-included").hidden = !config.calls;
  // Nothing to paste: the page is the letter and one button. Otherwise the steps show, numbered.
  const nothing = !!(config.model && (config.bot || config.imessage));
  $("intro-ready").hidden = !nothing;
  $("steps").hidden = nothing;
  // The shared AI is paid for after a free week; your own key never is.
  if (nothing && config.price) {
    const c = config.price.cents;
    $("price").textContent = `Free for ${config.price.trialDays} days, then $${(c / 100).toFixed(c % 100 ? 2 : 0)} a month. Or use your own AI key, free.`;
    $("price").hidden = false;
  }
});

// --- Step: the AI ---------------------------------------------------------
// Two choices: a key (whose company is read from the key itself), or a model on the owner's own computer.
let mode = "key";
let localId = "ollama";
const provider = $("provider");
provider.append(Object.assign(new Option("Choose…", ""), { disabled: true }));
for (const p of PROVIDERS.filter((p) => !p.local)) provider.append(new Option(p.label, p.id));
provider.value = "gemini";
/** The company a key is from, by its shape (undefined when it doesn't say). */
const detectProvider = (key) => PROVIDERS.find((p) => p.detect?.test(key));
// Until an unrecognised key's company is chosen, the page reads as Gemini's (the default).
const current = () => PROVIDERS.find((p) => p.id === (mode === "local" ? localId : provider.value)) ?? PROVIDERS[0];
/** Where a server on another computer appears, through the tunnel the page suggests. */
const TUNNEL_END = "http://127.0.0.1:18080/v1";

function press(attr, value) {
  for (const b of document.querySelectorAll(`[${attr}]`)) b.setAttribute("aria-checked", String(b.getAttribute(attr) === value));
}
/** The model box and its one-line summary ("Model: gemini-flash-lite-latest"). */
function showModel() {
  const p = current();
  $("model-more").hidden = p.id === "llamacpp"; // it serves whatever it was started with
  $("model-summary").textContent = `Model: ${$("model").value.trim() || p.model}${p.id === "ollama" && $("model").value.trim() === "auto" ? " (Momo picks one that fits and downloads it)" : ""}`;
}
function showProvider() {
  const p = current();
  $("ai-key").hidden = mode !== "key";
  $("ai-local").hidden = mode !== "local";
  $("model").value = p.model || "";
  $("model").placeholder = p.model || "the model's name, from the provider's docs";
  $("models").textContent = "";
  if (p.local) {
    $("server").value = $("server-more").open ? TUNNEL_END : p.url;
    $("tunnel").textContent = `ssh -N -L 18080:localhost:${p.port} you@that-computer`;
    $("local-help").textContent = p.id === "ollama"
      ? "Install Ollama from ollama.com and leave it running. Momo picks a model that fits this computer and downloads it."
      : "Start llama-server with --jinja (so it can use tools). Momo uses whichever model it serves.";
    say($("model-status"), "No key needed. Momo checks the model when it starts.", "ok");
  } else {
    say($("model-status"), "");
  }
  showModel();
}
function pickMode(which) {
  mode = which;
  press("data-ai", which);
  showProvider();
  if (which === "key") checkKey();
}
for (const b of document.querySelectorAll("[data-ai]")) b.addEventListener("click", () => pickMode(b.dataset.ai));
for (const b of document.querySelectorAll("[data-local]")) b.addEventListener("click", () => { localId = b.dataset.local; press("data-local", localId); showProvider(); });
provider.addEventListener("change", () => { showProvider(); checkKey(); });
$("model").addEventListener("input", showModel);
// On another computer: the address is the tunnel's end here. Back on this one: the usual address.
$("server-more").addEventListener("toggle", () => { $("server").value = $("server-more").open ? TUNNEL_END : current().url ?? ""; });
$("model").addEventListener("change", () => checkKey());
showProvider();

async function checked(el, run) {
  say(el, "Checking…");
  try {
    const r = await run();
    if (r.ok) return true;
    say(el, r.status === 401 || r.status === 403 || r.status === 400 ? "That was refused. Check you copied all of it." : `It answered ${r.status}. Try again in a minute.`, "bad");
  } catch {
    say(el, "Couldn't check it from this browser. That's fine: Momo checks again when it starts.", "");
  }
  return false;
}

/** The model field, without a provider typed in front ("groq/llama-…" → "llama-…"). */
function modelName() {
  const p = current();
  let m = $("model").value.trim();
  if (m.toLowerCase().startsWith(`${p.id}/`)) m = m.slice(p.id.length + 1);
  $("model").value = m;
  return m;
}

/** Model names this key can use, when the provider's list says (empty if unknown). */
async function modelIds(r) {
  try {
    const j = await r.clone().json();
    const list = j.data ?? j.models ?? [];
    return list.map((m) => String(m.id ?? m.name ?? "").replace(/^models\//, "")).filter(Boolean);
  } catch { return []; }
}

/** A pasted key: which company it's from (by its shape, or ask), then a check with that company. */
let lastKey = "";
async function checkKey() {
  if (mode !== "key") return;
  const key = $("key").value.trim();
  if (!key) return say($("model-status"), "");
  if (key !== lastKey) {
    lastKey = key;
    const found = detectProvider(key);
    $("key-from").hidden = !!found;
    if (found && found.id !== provider.value) { provider.value = found.id; showProvider(); }
    if (!found) {
      provider.value = "";
      showProvider();
      return say($("model-status"), "Which company is this key from?");
    }
  }
  if (!provider.value) return say($("model-status"), "Which company is this key from?");
  const p = current();
  let ids = [];
  const ok = await checked($("model-status"), async () => {
    const r = await p.check(key);
    if (r.ok) ids = await modelIds(r);
    return r;
  });
  if (!ok) return;
  const list = $("models");
  list.textContent = "";
  for (const id of ids) list.append(new Option(id, id));
  const model = modelName();
  // The usual model isn't on this key: open the model box, which is otherwise tucked away.
  if (ids.length && !ids.includes(model)) {
    $("model-more").open = true;
    return say($("model-status"), `The key works, but it has no model called "${model}". Try one of: ${ids.slice(0, 6).join(", ")}`, "bad");
  }
  say($("model-status"), `Your ${p.label} key works.`, "ok");
}
// Pasting is enough: the key is checked as soon as it's in the box.
let typing;
$("key").addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(checkKey, 400); });
$("key").addEventListener("change", () => { clearTimeout(typing); checkKey(); });

// --- Step: the bot --------------------------------------------------------
let botName = "";
$("bot").addEventListener("change", async () => {
  const t = $("bot").value.trim();
  if (!BOT_TOKEN.test(t)) return say($("bot-status"), "That doesn't look like a bot token (numbers, a colon, then letters).", "bad");
  const el = $("bot-status");
  const ok = await checked(el, async () => {
    const r = await fetch(`https://api.telegram.org/bot${t}/getMe`);
    if (r.ok) botName = (await r.json()).result?.username ?? "";
    return r;
  });
  if (ok) say(el, `Found your bot: @${botName}`, "ok");
});

// --- Step: what Momo can use ----------------------------------------------
$("where").addEventListener("change", () => {
  $("where-note").textContent = {
    web: "Momo uses websites in a browser window of its own. It starts with a copy of your Chrome or Edge sign-ins and saved passwords, so it's already logged in where you are; your own browser isn't touched.",
    local: "Momo can also use apps on this computer, like a person at the screen. It does what you text and tells you what it did. Only you can text it.",
    full: "Momo can use apps, read your files and run commands on this computer, so it finishes errands by itself and tells you what it changed. Only you can text it.",
  }[$("where").value];
});

// --- Step: download ---------------------------------------------------------
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const b64text = (s) => btoa(unescape(encodeURIComponent(s)));
const guessOs = () => (/Win/.test(navigator.platform) ? "windows" : /Mac|iP/.test(navigator.platform) ? "mac" : "linux");
let os = guessOs();

const OS = {
  mac: { label: "Mac", file: "Install Momo.zip", how: "Open the file you just downloaded: it unpacks to Install Momo.command. Open that. If your Mac says it can't be opened, right-click it and choose Open; it's a plain script you can read." },
  windows: { label: "Windows", file: "Install Momo.cmd", how: "Open the file you just downloaded. If Windows says it protected your PC, choose More info, then Run anyway." },
  linux: { label: "Linux", file: "install-momo.sh", how: "Run the file you just downloaded in a terminal:  sh ~/Downloads/install-momo.sh" },
};

/** One file that carries the settings and runs the installer. */
function installerFor(which, envText) {
  const env64 = b64text(envText);
  if (which === "windows") {
    return `@echo off\r\ntitle Momo\r\necho Installing Momo. This takes a minute or two.\r\npowershell -NoProfile -ExecutionPolicy Bypass -Command "$env:MOMO_ENV_B64='${env64}'; irm ${origin}/install.ps1 | iex"\r\npause\r\n`;
  }
  return `#!/bin/sh\n# Installs Momo on this computer and starts it. Settings are below, encoded; nothing else is in this file.\nMOMO_ENV_B64='${env64}'\nexport MOMO_ENV_B64\ncurl -fsSL ${origin}/install.sh | sh\n${which === "mac" ? 'echo; echo "You can close this window."\n' : ""}`;
}

async function settings() {
  const st = $("get-status");
  const lines = [`# Momo settings, made at ${origin} on ${new Date().toISOString().slice(0, 10)}. Keep private: it holds keys.`];
  let relay = null;
  try {
    const r = await fetch("/api/devices", { method: "POST" });
    if (r.ok) relay = await r.json();
  } catch {}
  if (config.model) {
    if (!relay) throw new Error("This site isn't answering right now. Try again in a minute.");
    lines.push(`MOMO_MODEL=custom/${config.model.name}`, `MOMO_MODEL_BASE_URL=${origin}/api/model/v1`, `MOMO_MODEL_API_KEY=${relay.token}`);
  } else {
    const p = current();
    const key = $("key").value.trim();
    const model = modelName();
    if (p.keyEnv && !key) throw new Error("Paste your AI key first.");
    if (p.keyEnv && !detectProvider(key) && ($("key-from").hidden || !provider.value)) {
      $("key-from").hidden = false;
      throw new Error("Choose which company your AI key is from.");
    }
    if (!model) throw new Error("Enter the model's name.");
    if (p.check) {
      const r = await p.check(key).catch(() => null);
      if (r && (r.status === 401 || r.status === 403)) throw new Error("That AI key was refused. Check you copied all of it.");
      const ids = r && r.ok ? await modelIds(r) : [];
      if (ids.length && !ids.includes(model)) throw new Error(`That key has no model called "${model}". Try one of: ${ids.slice(0, 6).join(", ")}`);
    }
    lines.push(`MOMO_MODEL=${p.id}/${model}`);
    if (p.keyEnv) lines.push(`${p.keyEnv}=${key}`);
    // A local model server somewhere other than its usual address (another port, or an SSH tunnel's end).
    const server = $("server").value.trim();
    if (p.url && server && server !== p.url) {
      if (!/^https?:\/\/[^\s]+$/.test(server)) throw new Error("The server address should look like http://127.0.0.1:8080/v1");
      lines.push(`MOMO_LOCAL_BASE_URL=${server}`);
    }
  }
  if (config.bot || config.imessage) {
    if (!relay?.pair) throw new Error("This site isn't answering right now. Try again in a minute.");
    lines.push(`MOMO_PAIR_CODE=${relay.pair}`);
  } else {
    const bot = $("bot").value.trim();
    if (!BOT_TOKEN.test(bot)) throw new Error("Paste your Telegram bot token first.");
    lines.push(`TELEGRAM_BOT_TOKEN=${bot}`);
  }
  lines.push(`MOMO_MASTER_KEY=${b64(crypto.getRandomValues(new Uint8Array(32)))}`, "MOMO_SINGLE_OWNER=1");
  if ($("where").value !== "web") lines.push("MOMO_DESKTOP=local");
  if ($("where").value === "full") lines.push("MOMO_ACCESS=full");
  const limit = $("limit").value.replace(/[^\d.]/g, "");
  if (!limit) lines.push("MOMO_SPEND_LIMIT=none");
  else if (Number(limit) !== 200) lines.push(`MOMO_SPEND_LIMIT=${Number(limit)}`);
  if ($("awake").value === "always") lines.push("MOMO_MAINTENANCE=off");
  if ($("awake").value === "lid") lines.push("MOMO_MAINTENANCE=off", "MOMO_LID=awake");
  if ($("awake").value === "off") lines.push("MOMO_AWAKE=off");
  if ($("bland").value.trim()) lines.push(`BLAND_API_KEY=${$("bland").value.trim()}`);
  else if (config.calls && relay) lines.push("MOMO_CALLS=relay"); // the site places calls; nothing to sign up for
  if (relay) lines.push(`MOMO_RELAY_URL=${origin}`, `MOMO_RELAY_TOKEN=${relay.token}`);
  else say(st, "Note: this site's relay didn't answer, so secure links will only open on this computer.");
  return { text: lines.join("\n") + "\n", relay };
}

// A zip that marks its one file executable. Browsers drop the execute bit on a
// plain download, so a Mac can't run a bare .command; it unpacks a zip correctly.
const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function zipExecutable(name, text) {
  const data = new TextEncoder().encode(text);
  const fname = new TextEncoder().encode(name);
  let crc = 0xffffffff;
  for (const b of data) crc = CRC[(crc ^ b) & 0xff] ^ (crc >>> 8);
  crc = (crc ^ 0xffffffff) >>> 0;
  const le = (n, bytes) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 0xff);
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const common = [...le(20, 2), ...le(0, 2), ...le(0, 2), ...le(dosTime, 2), ...le(dosDate, 2), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(fname.length, 2), ...le(0, 2)];
  const local = [...le(0x04034b50, 4), ...common, ...fname];
  const unixMode = 0o100755; // a regular file, executable
  const central = [...le(0x02014b50, 4), ...le(0x031e, 2), ...common, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le((unixMode << 16) >>> 0, 4), ...le(0, 4), ...fname];
  const cdOffset = local.length + data.length;
  const end = [...le(0x06054b50, 4), ...le(0, 2), ...le(0, 2), ...le(1, 2), ...le(1, 2), ...le(central.length, 4), ...le(cdOffset, 4), ...le(0, 2)];
  return new Uint8Array([...local, ...data, ...central, ...end]);
}

function download(name, content) {
  const url = URL.createObjectURL(new Blob([content], { type: name.endsWith(".zip") ? "application/zip" : "text/plain" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

$("download").addEventListener("click", async () => {
  await ready;
  const st = $("get-status");
  $("download").disabled = true;
  say(st, "Making your installer…");
  try {
    const { text, relay } = await settings();
    download(OS[os].file, os === "mac" ? zipExecutable("Install Momo.command", installerFor(os, text)) : installerFor(os, text));
    say(st, `Saved ${OS[os].file} to your Downloads.`, "ok");
    $("after").hidden = false;
    $("os-how").textContent = OS[os].how;
    const link = $("bot-link");
    // iMessage: the link opens Messages with the pairing code already written; on a computer, the code is shown to type.
    const im = $("im-how");
    im.hidden = !config.imessage;
    if (config.imessage) {
      $("im-link").textContent = config.imessage;
      $("im-link").href = `sms:${config.imessage}&body=${encodeURIComponent(relay.pair)}`;
      $("im-code").textContent = relay.pair;
    }
    $("tg-how").hidden = !!config.imessage && !config.bot;
    if (config.bot) {
      link.textContent = `t.me/${config.bot}`;
      link.href = `https://t.me/${config.bot}?start=${relay.pair}`;
    } else if (config.imessage) {
      link.href = "#";
    } else {
      link.textContent = botName ? `t.me/${botName}` : "your bot";
      link.href = botName ? `https://t.me/${botName}` : "#";
    }
  } catch (e) {
    say(st, e.message, "bad");
    // Point at the step that needs attention.
    if (!config.model || !(config.bot || config.imessage)) {
      if (/model/i.test(e.message)) $("model-more").open = true;
      if (/server address/i.test(e.message)) $("server-more").open = true;
      (/bot/i.test(e.message) ? $("bot") : /server address/i.test(e.message) ? $("server") : /model/i.test(e.message) ? $("model") : $("key")).focus();
    }
  } finally {
    $("download").disabled = false;
  }
});

// What staying awake means on the computer that was picked.
function awakeNote() {
  $("awake-note").textContent = {
    rest: os === "windows"
      ? "Momo stops this computer from going to sleep, so a text is answered at any hour; the screen still turns off. From 3 to 5 at night it lets go, so Windows can sleep, update or restart, and the computer wakes itself at 5. A laptop still sleeps when its lid is closed."
      : "Momo stops this computer from going to sleep, so a text is answered at any hour; the screen still turns off. The nightly rest is for Windows only: this computer couldn't wake itself afterwards, so it stays awake. A laptop still sleeps when its lid is closed.",
    always: "Momo stops this computer from going to sleep at any hour; the screen still turns off. A laptop still sleeps when its lid is closed.",
    lid: os === "mac"
      ? "A Mac can't be kept awake with its lid closed without an administrator's password, so Momo keeps it awake around the clock and a closed lid still sleeps. Plug in a screen and a closed Mac stays awake by itself."
      : os === "windows"
        ? "Momo keeps this computer awake at any hour, and while it's plugged in, closing the lid doesn't put it to sleep. On battery a closed lid still sleeps, so it won't overheat in a bag. Your usual setting comes back when Momo stops."
        : "Momo keeps this computer awake at any hour, also with the lid closed.",
    off: "Momo leaves the computer alone. Texts sent while it sleeps are answered when it wakes.",
  }[$("awake").value];
}
$("awake").addEventListener("change", awakeNote);

function pickOs(which) {
  os = which;
  awakeNote();
  for (const b of document.querySelectorAll("[data-os]")) b.setAttribute("aria-pressed", String(b.dataset.os === which));
}
for (const b of document.querySelectorAll("[data-os]")) b.addEventListener("click", () => pickOs(b.dataset.os));
pickOs(os);
