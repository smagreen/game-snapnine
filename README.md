# SnapNine

A 9 × 9 block puzzle for the browser, built for a phone held upright first. Place the three pieces offered; full rows, columns and 3 × 3 boxes clear. No server, no account: everything stays on the device.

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
