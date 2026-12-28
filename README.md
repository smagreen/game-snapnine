# SnapNine

**▶ Play it at [snapnine.aws-playground.net](https://snapnine.aws-playground.net)**: on a phone, use Add to Home Screen to get it as an app.

A 9 × 9 block puzzle for the browser, built for a phone held upright first. Place the three pieces offered; full rows, columns and 3 × 3 boxes clear. No server, no account: everything stays on the device.

- Three games: **Normal**, **Easy** (smaller pieces more often, and every set of three can be placed) and a **Daily challenge** (the same pieces for everyone each day).
- Four colour themes, including a dark one, and an option for placed blocks to keep their colours.
- Resumes where you left off, with a best score for each game.

Design: [docs/specs/2026-12-27-snapnine-design.md](docs/specs/2026-12-27-snapnine-design.md).

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright: Chromium, Firefox, iPhone and iPad WebKit)
npm run build      # typecheck + production build into dist/
npm run deploy     # build and publish to https://snapnine.aws-playground.net
```

Home-screen icons are drawn from `public/app-icon.svg`: after changing it, run `node scripts/make-icons.mjs`.
