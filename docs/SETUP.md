# Set up Momo

When you're done, you text Momo on Telegram and it does the errand: on
websites, and if you want, in any app on your computer, like a person sitting
at the screen. It always asks before it buys, books, sends or deletes anything.

Momo has two halves:

- **The website** (`apps/web`, on Vercel). People get Momo there. It also does
  the few things that need a public address: it gives secure links and live
  views a place to open on a phone (holding only ciphertext and pictures), and,
  if the site's operator has set them up, it provides one shared Telegram bot
  and one shared AI key so people don't need their own.
- **Momo itself**, running on each person's own computer (Mac, Linux or
  Windows) as a background service. It needs no Redis or Docker; it keeps its
  state in `~/.momo`.

## For people getting Momo

With a site whose operator pre-filled the AI and the bot, it's three steps:

1. Open the Momo website and click **Try Momo**.
2. Open the file it saved (`Install Momo.zip` on a Mac, which unpacks to `Install Momo.command`; `Install Momo.cmd`
   on Windows, `install-momo.sh` on Linux). It installs everything into
   `~/.momo`, including its own Node.js if needed, starts Momo, and sets it to
   start whenever you log in. A Mac may say the file can't be opened: right-click
   it and choose Open. Windows may say it protected your PC: More info, Run anyway.
3. Tap the Telegram link the page shows and say hi.

Without a pre-filled site, the page also asks for an AI key (it links to where
to get one) and a Telegram bot token from @BotFather, checks both in your
browser, and puts them in the same downloaded file. Nothing you type reaches
the site.

Momo keeps the computer awake while it runs, so a text is answered at any hour (the screen still turns off; a laptop still sleeps with its lid closed, and `MOMO_AWAKE=off` in `~/.momo/momo.env` leaves the computer be). On Windows there is a nightly maintenance window, 03:00-05:00, when the computer may sleep, update or restart; it wakes itself at the end. `MOMO_MAINTENANCE=01:00-02:30` moves it, `MOMO_MAINTENANCE=off` removes it; run the installer again after changing it. Open the installer again
to update; your saved logins and settings are kept. Logs are in
`~/.momo/momo.log`.

## For whoever runs the website (once)

1. Import this repo in Vercel. Either leave Root Directory at the repo root
   or set it to `apps/web`; both deploy the site. There's no build step and
   no dependencies.
2. In the project's **Storage** tab, add **Upstash Redis** and connect it
   (`vercel integration add upstash/upstash-kv`). The relay keeps sealed
   answers, pictures and queued messages there, each for minutes to a day.
3. Optional but what makes it simple for people: environment variables for
   the shared parts.
   - `MOMO_MODEL=provider/model` plus that provider's key (`GEMINI_API_KEY`,
     `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, …). Devices then call the model
     through the site; the key never leaves the server. Use a paid key: a free
     tier runs out after one errand.
   - `TELEGRAM_BOT_TOKEN` for one shared bot (make it once with @BotFather).
   - `SENDBLUE_API_KEY_ID`, `SENDBLUE_API_SECRET_KEY` and `SENDBLUE_NUMBER` for one shared iMessage line
     (a paid line from sendblue.com; no Mac needed). People text the line from Messages; the
     site registers its webhook by itself. Works beside the Telegram bot or instead of it.
   - `BLAND_API_KEY` (from bland.ai) so every Momo can phone businesses on your key: people get calling
     with nothing to sign up for. Each Momo is capped at 20 calls a day, 10 minutes each.
   - Or iMessage for free, through a Mac you own: set `MOMO_GATEWAY_TOKEN` (any long random string) and
     `MOMO_IMESSAGE_ADDRESS` (what people text: that Mac's Apple Account email, or its phone number if an
     iPhone is signed in to the same account). Then on the Mac: install Momo from the site as usual, add
     `MOMO_GATEWAY_TOKEN=<the same string>` to `~/.momo/momo.env`, and run the installer again. In System
     Settings > Privacy & Security give Full Disk Access to `~/.momo/node/bin/node` (so it can read Messages)
     and allow it to control Messages the first time it sends. The Mac must stay on with Messages signed in.
     The site points its webhook at itself and routes each chat to the Momo
     that paired with it. Set `MOMO_PUBLIC_URL` to the site's https address.
   - `STRIPE_SECRET_KEY` to charge for the shared AI and calls (`vercel integration add stripe`
     adds it). Each Momo gets a free week from the day it's set up (`MOMO_TRIAL_DAYS`, default 7),
     then `MOMO_PRICE_CENTS` a month (default 1500, $15). When the week is over, Momo texts its owner a
     link to Stripe Checkout; once they pay it carries on. The site checks the subscription with Stripe
     twice a day, so a cancelled one stops by itself, with no webhook to set up. People on their own AI key
     never pay.
4. Deploy. The site's home page is the download page.

Costs: every device polls the site for messages (every 1.5 s during a
conversation, every 6 s when idle), and each poll is one Upstash command.
Upstash's free tier covers one or two devices; after that it's about
$0.20 per 100,000 commands. Model usage is billed to the shared key.
Anyone who can reach the site can create a device, so the relay rate-limits
model calls per device and device creation per IP.

Try the site locally without Vercel: `npm run web` (http://localhost:3000).
Set the same environment variables to try the shared bot and model.

## Other ways to run Momo

**By hand on your computer** (developers):

```bash
git clone https://github.com/abaskabato/momo.git && cd momo
npm install
npm run setup   # asks for a model key and bot token, checks them, writes .env
npm start       # prints your bot's link
```

**On a server for many people:** set `REDIS_URL` and a `PUBLIC_URL` (https),
or use `docker compose up -d`. With a public address, secure links, live views
and phone-call results come straight to the server, so no relay is needed.

Where Momo works (`MOMO_DESKTOP` in `momo.env`):

| Setting | What Momo can do | Who can use it |
|---|---|---|
| unset (default) | Anything on websites. On your own computer: a visible Chrome or Edge window of Momo's own, which starts with a copy of your everyday browser's sign-ins and saved passwords (`MOMO_SIGN_INS=none` to keep it separate). On a server: a private hidden browser per person | You (or many people, on a server) |
| `local` | Any app on this computer, via [agent-desktop](https://github.com/vercel-labs/agent-desktop). The installer walks through the Mac accessibility permission | Only you |
| `local` + `MOMO_ACCESS=full` | Everything on this computer: apps, plus reading files and running commands directly. It looks freely; every change (the exact command, or the file it would replace) is texted to you and waits for your YES. It can't read its own keys in `~/.momo` | Only you |
| `cloud` | Any app, in a fresh Linux desktop per errand (`docker build -f Dockerfile.desktop -t momo-desktop .`) | Many people |

## Good to know

- **Already signed in.** The first time it starts, Momo copies your Chrome
  profile (Edge if there's no Chrome) into `~/.momo/browser-profile`. If that
  browser is open, Windows holds the files: Momo texts you to close it once,
  then copies at the next errand. It is a one-time copy; later sign-ins you do
  in Momo's window are kept there.
- **Small AI allowances.** If the model says a request is too large (free
  tiers), Momo cuts pages down and carries on, slowly. A paid key is much
  faster.
- **Live view** (Momo shows you its browser so you can tap through a CAPTCHA)
  works everywhere: through the website when the computer has no public
  address, straight from the server when it has one.
- **Phone calls** (`BLAND_API_KEY`, optional on the setup page): for places
  with no online booking, a voice agent phones them with your request, only
  after your YES, and Momo texts you how it went. Works on a personal
  computer (Momo asks the provider how the call went) and on a server (the
  provider calls back). Billed by Bland per minute.
- **Inbound email** (`MOMO_EMAIL_DOMAIN`) needs a server with a public
  address. On a personal computer Momo asks you for emailed codes instead.
- `.env.example` documents every setting.
- `npm run eval` measures how many real errands get done. It never buys or
  books: it stops at every "Reply YES". It needs a paid model key.
- `npm test` runs the test suite. Some tests use Redis, and the cloud-computer
  test needs the `momo-desktop` image.

## Running on a local model (Ollama)

Momo can run on a model on the owner's own computer, with no AI key and nothing sent to an AI company.

1. Install Ollama (ollama.com) and leave it running.
2. In `momo.env`: `MOMO_MODEL=ollama/auto` (the setup page writes this when you pick Ollama).

With `auto`, Momo picks a Gemma 4 size that fits the computer, as Tiles (tiles.run) does:

| This computer | Model |
|---|---|
| Apple silicon, 32 GB or more | `gemma4:26b` (4B active of 26B, fast for its size) |
| Apple silicon, 16 GB; or an NVIDIA card with 10 GB or more | `gemma4:12b` |
| Apple silicon, 12 GB; an NVIDIA card with 7 GB; or 16 GB without a usable graphics card | `gemma4:e4b` |
| Anything smaller | `gemma4:e2b` |

An NVIDIA card with 20 GB or more also gets `gemma4:26b`. Without a graphics card Ollama runs the model on the
processor, where a big one is too slow to text with, so those computers get a small one. To choose yourself, name
the model: `MOMO_MODEL=ollama/qwen3.5:4b`.

If Ollama doesn't have the model yet, Momo downloads it at startup (a few GB, once) and logs the progress.
Anyone who texts before it's done is told it's still downloading. With a frontier model set (below), that
model answers in the meantime.

On a person's own computer, Momo's local web server (port 8787) only accepts connections from that computer,
so nothing else on the same wifi can reach it, and it only takes requests from Momo's own pages, so other
websites open in the owner's browser can't use it either. A server for many people (with `REDIS_URL` or `PUBLIC_URL`)
listens on every address. `MOMO_LISTEN` overrides either.

What Momo does for a local model:

- Talks to Ollama through its own API (`/api/chat`), so it can ask for a 16k-token context window. Ollama's
  default is 4k on computers with under 24 GB of video memory, which cuts off the start of an errand's
  instructions. Change it with `MOMO_LOCAL_CONTEXT`.
- Turns the model's thinking off (`think: false`), which makes small Qwen models several times faster per step.
  `MOMO_LOCAL_THINK=1` turns it back on.
- Keeps the model loaded for 30 minutes between steps (`MOMO_LOCAL_KEEP_ALIVE`).
- Uses the light errand loop: about a quarter of the instructions and tool text, smaller page views, the last
  page only, and old steps dropped in batches so Ollama can reuse what it already read.
- Runs a tool call the model wrote out as text (small Qwen models sometimes do this) instead of stopping.

### A model on another computer (SSH tunnel)

The model doesn't have to run on the computer Momo runs on. A desktop with more memory or a graphics card can
serve it, reached through an SSH tunnel so nothing is opened up on the network:

    ssh -N -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -L 18080:localhost:8080 you@that-pc

Then, in `momo.env`, for llama.cpp's `llama-server` (start it with `--jinja` so tool calls work):

    MOMO_MODEL=llamacpp
    MOMO_LOCAL_BASE_URL=http://127.0.0.1:18080/v1

or for Ollama on that computer (tunnel to its port 11434): `MOMO_MODEL=ollama/<model>` and
`MOMO_LOCAL_BASE_URL=http://127.0.0.1:<port>/v1` (`OLLAMA_HOST=127.0.0.1:<port>` works too). Name the Ollama
model yourself: `ollama/auto` sizes the model for the computer Momo runs on, not the one serving it. LM Studio
(`lmstudio/<model>`) works the same way.

`MOMO_LOCAL_BASE_URL` moves only the local model, so a `MOMO_FRONTIER_MODEL` (below) still goes to its own
provider. A model on a processor without a graphics card reads a long errand slowly, so a local step may take
up to 15 minutes before Momo gives up on it (`MOMO_LOCAL_TIMEOUT`, in seconds). A text-only model (most
llama-server setups without `--mmproj`) is detected on the first screenshot, and the errand carries on reading
pages as text. If the tunnel is down, Momo's reply says so.

A 4B model can do simple errands but gets lost on long or unusual ones. For those, add a frontier model:

    MOMO_FRONTIER_MODEL=anthropic/claude-opus-5-5
    ANTHROPIC_API_KEY=...

The local model then does each step, and the frontier model takes over (for three steps) when the local one
fails, returns something unusable, repeats itself or hits errors twice in a row. The frontier model also makes
every final step (finishing, approving a purchase, filling a card, placing a call), so "done" is never
reported on the small model's word alone. Momo's log says each time the frontier model takes over, and at
the end of each errand how many tokens it used.

