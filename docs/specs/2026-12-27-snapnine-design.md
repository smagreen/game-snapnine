---
created: 2026-12-27
tags:
  - gaming
  - design
---
# SnapNine: Design

This spec goes with the "SnapNine Block Game" note in Steve's Obsidian vault. The note holds the requirements and the answers to questions. The decisions log is in §13.

**(builder's call)** marks a default chosen during design that the builder may change. Everything else is agreed.

## 1. Intent

SnapNine is a block puzzle on a 9 × 9 board split into nine 3 × 3 boxes, like a Sudoku grid. It runs in the browser and is built for a phone held upright first, but it also plays well on an iPad or a desktop. The game offers three pieces at a time, and the player drags each one onto the board. A full row, column or 3 × 3 box clears. The game ends when none of the pieces left can be placed. Scores and the game in progress are saved on the device. There is no server and no account.

## 2. Goals, non-goals, anti-goals

**Goals**
- Dragging feels exact with a thumb: you always see where the piece will land, and what it will clear, before you let go.
- Clears feel satisfying, with a short animation, a sound and the points scored, and combos and streaks are clearly marked.
- One-handed play on a phone held upright. It still looks good on larger screens.
- Closing the tab or coming back days later loses nothing.

**Non-goals (this version)**
- Rotating pieces. Pieces arrive already turned, and the player can't rotate them.
- Undo.
- Accounts, leaderboards, sync between devices, multiplayer.
- A deal that is weighted or made easier on purpose (see §3.3; a difficulty strategy may come in a later phase).

**Anti-goals: these count as failure even if everything else works**
- A piece that lands somewhere other than the preview showed, or a drag that scrolls or zooms the page.
- The finger hiding the piece or the spot it will land on.
- A score that doesn't match the rules in §5.
- A game that ends while a piece still fits, or that carries on when none fits.
- Lost progress or a lost best score.

## 3. Board and pieces

### 3.1 Board
- 81 cells in 9 rows and 9 columns. The nine 3 × 3 boxes alternate between two shades, so the boxes are easy to see.

### 3.2 Pieces
There are 12 piece types and 38 different orientations in all. The first 9 were in the original spec. Steve added the last three after phase 4: the diagonal, the S/Z and the C.

| Type | Blocks | Bounding box | Orientations |
|---|---|---|---|
| Line 1 | 1 | 1 × 1 | 1 |
| Line 2 | 2 | 1 × 2 | 2 (across, down) |
| Line 3 | 3 | 1 × 3 | 2 |
| Line 4 | 4 | 1 × 4 | 2 |
| Small L | 4 | 3 × 2 | 8 (4 turns × mirror) |
| Big L | 5 | 3 × 3 (two arms of 3 sharing a corner) | 4 |
| Small T | 4 | 3 × 2 (a bar of 3 with 1 stem) | 4 |
| Big T | 5 | 3 × 3 (a bar of 3 with a stem of 2) | 4 |
| Square | 4 | 2 × 2 | 1 |
| Diagonal 2 | 2 | 2 × 2 (two blocks corner to corner) | 2 |
| S/Z | 4 | 3 × 2 (two pairs, the top pair offset by one) | 4 (S and Z, each 2 turns) |
| C | 5 | 3 × 2 (a bar of 3 with an arm at each end) | 4 |

- Shapes are written as lists of cell offsets in `src/game/pieces.ts`. A unit test produces every turn and mirror from a base shape and checks that the table above has every distinct one exactly once.

### 3.3 The deal
- Three pieces are offered at a time, side by side in the tray under the board.
- The player places all three, in any order. The next three appear when the last one is placed.
- **Normal: random, with nothing weighted or checked (agreed).** For each piece the game picks one of the 9 types at random, then one of that type's orientations at random **(builder's call: choosing the type first stops the 8 Small L turns making that piece four times as common as the others)**. A new deal can be impossible to place, and then the game is over at once.
- The deal uses a seeded random generator, and its state goes in the save. A reload therefore can't re-roll a bad deal, and tests can fix the sequence.

### 3.4 Easy (phase 4)
- **Steve asked for two difficulties: Normal (the deal above) and Easy.**
- **Easy, builder's calls:**
  - The five-block shapes (Big L, Big T and C) come up half as often as the others.
  - A set of three is dealt only if all three can be placed on the board as it stands, one after another in some order, with clears counted between them. The game tries up to 40 random sets. Each check has a fixed budget of placements, so a crowded board can't stall the game.
  - If no set can be shown to fit, it deals the first one in which at least one piece fits, or failing that the last one tried.
  - Placing the pieces well is still up to the player: a poor placement can still end the game partway through a set.
  - The scoring is the same as Normal.
- Normal deals exactly as before, so saves from earlier phases carry on unchanged.

### 3.5 Daily challenge (phase 4)
- The player's local date (YYYY-MM-DD) is turned into a seed. The deal is Normal, so it depends only on the seed, not on how the pieces are played. Everyone gets the same pieces in the same order that day, on any device.
- **Builder's calls:**
  - The challenge can be played as often as you like. Restart and Try again begin it again with the same pieces.
  - The best score is kept for each day, for the last 60 days.
  - The game-over card shows the day and today's best, with a Share button. It uses the system share sheet where there is one, and otherwise copies the text to the clipboard.
  - A daily game left unfinished is resumed on the same day. On a later day it gives way to that day's challenge, with a short notice.

## 4. Play

### 4.1 Dragging
- Press a piece in the tray to pick it up. It grows from tray size to board size.
  - **Touch:** the piece floats a set distance **above** the finger **(builder's call: about 1.5 cells)**, so the finger never hides it.
  - **Mouse:** the piece sits under the pointer, with no gap.
- While dragging over the board, the piece snaps to the nearest cells:
  - **It fits:** a ghost shows where it would land, and every row, column and box it would complete is highlighted.
  - **It doesn't fit:** there's no ghost, and the piece is drawn faded.
- Let go where it fits and it is placed. Let go anywhere else and it flies back to its slot in the tray.
- Pointer Events with pointer capture, and `touch-action: none` on the play area, so a drag never scrolls or zooms the page.
- **Pieces that can't fit:** a piece in the tray that fits nowhere on the board is greyed out. It is updated after every placement.

### 4.2 Clearing
- After each placement, the game finds every full row, column and 3 × 3 box and clears them all at once.
- Where a row and a box cross, the shared blocks clear only once, and they score only once (§5).
- Clear animation: the blocks flash, then shrink and fade, in a quick ripple across the line or box **(builder's call: under 400 ms, so play never waits for it)**. The next drag can start while it's still running.

### 4.3 Game over
- The game is over when none of the pieces still in the tray can be placed anywhere. This is checked after every placement and after every new deal.
- The game-over card shows:
  - the score and the best score, with "New best!" when the record was beaten
  - the number of lines and boxes cleared, and the longest streak
  - a **Play again** button
- The final board stays visible behind the card.

## 5. Scoring

For each placement, in this order:

| Item | Points |
|---|---|
| Placing | 1 per block in the piece |
| Clearing | 2 per block cleared (each block counted once) |
| Combo (2 or more lines or boxes cleared by one placement) | +20 for each one after the first: 2 → +20, 3 → +40, 4 → +60 |
| Streak (the 3rd or later clearing placement in a row) | +10 × the streak length: 3rd → +30, 4th → +40 … |
| Board clear (the board is empty after a clear) | +100 |

- **Streak counter:** it goes up by 1 on each placement that clears something, and goes back to 0 on any placement that clears nothing. A streak runs across deals. It is saved with the game.
- **Worked example:** a Line 3 completes a row and a box that share 3 cells. Placing scores 3. 15 blocks clear (9 + 9 − 3), scoring 30. The combo adds +20. If this is the 3rd clearing placement in a row, the streak adds +30. Total: 83.
- **On screen:**
  - The score counts up to its new value.
  - "+83" rises from where the clear happened.
  - Combos and streaks get a short banner, such as "Combo ×2" or "Streak 4".
- The best score is kept on the device.

## 6. Screen layout

**Phone, upright (main target):**
```
┌──────────────────────┐
│ ⚙   1 240     ★ 3 880 │  score, best, menu
│                      │
│  ┌──┬──┬──┐          │
│  │  │  │  │  9 × 9   │  board: full width less margins
│  ├──┼──┼──┤          │
│  │  │  │  │          │
│  ├──┼──┼──┤          │
│  │  │  │  │          │
│  └──┴──┴──┘          │
│                      │
│   [▚]   [▙]   [▬]    │  tray: three pieces, smaller
└──────────────────────┘
```
- The board sits a little above the middle and the tray is in thumb reach. It is sized so the board, the tray and the lifted-piece gap all fit on screen without scrolling.
- **Tray size (builder's call):** pieces are drawn at about 55% of the board's cell size. Each slot is big enough for the largest piece (3 × 3), and the whole slot can be pressed, not just the blocks.
- **Larger screens (iPad, desktop):** the same layout, centred. The board grows to fit the height, up to a maximum **(builder's call: cells up to about 64 px)**. When the screen is much wider than it is tall, the tray moves to the right of the board.
- Safe-area insets are respected (notch, home bar).

**Look (agreed: polished and engaging, with depth to the blocks):**
- Our own style, not a copy of any existing game's look. Light and bright, because Steve found Jigsaw's first look too dark.
- **Blocks look solid, like raised tiles:**
  - a rounded square with a bevelled rim: lighter on the top and left edges, darker on the bottom and right, as if lit from the top left
  - a gently curved top face (a soft gradient), with a gloss highlight near the top-left corner
  - a soft shadow cast onto the board below and to the right
  - **colour has a meaning:** colour marks the pieces in play. Each piece in the tray, and the piece being held, is a rich, saturated colour (one per piece type). When placed, its blocks fade within about half a second into **one calm board colour** (soft periwinkle, unlike any piece colour). Rows and boxes about to clear light up in the held piece's colour, and burst in it
- **The board is a slightly sunken tray:** a rounded panel with an inner shadow. Empty cells are shallow recesses, so placed blocks look as if they sit in slots. The 3 × 3 boxes alternate between two shades.
- **Depth while dragging:**
  - a lifted piece grows slightly and casts a larger, softer shadow, so it looks raised above the board
  - when it's put down, it settles into the cells with a quick drop and a small bounce
  - the ghost is a faint, recessed outline in the piece's colour
- **Clears:** blocks light up, pop upwards, then burst into a few small fragments in their colour.
- **Rendering:** each colour's block is drawn once to an offscreen bitmap at the current cell size and pixel ratio, then stamped, so the detail costs nothing per frame.
- A light, gently graded background. The HUD, banners and cards use the same rounded, raised style.

### 6.1 Colour themes (phase 4)
- **Builder's calls:** four themes:
  - **Lavender:** the original look, and the default
  - **Mint**
  - **Sand**
  - **Night:** a dark theme
- A theme changes the page, the board, the colour that placed blocks settle into, and the accent used by buttons, banners and the score.
- **The piece colours are the same in every theme,** so colour still means "in play" (Steve, after phase 1).
- The theme is set before the first paint, so a dark theme doesn't flash light while the page loads.

**Menu (⚙):**
- Game: Normal, Easy or Daily, with a one-line description of each.
- Colours: the four theme swatches.
- Keep colours on/off (off by default): placed blocks stay in their piece's colour, so the board is multi-coloured, instead of settling into the board colour. It takes effect at once, including for blocks already on the board, since the board stores each block's colour.
- Sound on/off.
- How to play (rules, scoring and the three games, in brief).
- New game, which asks first if a game is in progress. In Daily it is "Restart".
- The header label above the score shows the mode: "Score", "Easy", or "Daily · 28 Dec".

## 7. Saving

- Everything is kept in localStorage under one versioned key **per mode** (Normal, Easy, Daily), and saved after every placement. Switching mode never loses a game: each mode's game waits for its return. The save holds:
  - the board (cell colours)
  - the pieces in the tray
  - the score
  - the streak counter
  - the game totals (lines, boxes, longest streak)
  - the random generator's state
  - the difficulty, and the day for a daily challenge
- Normal keeps the keys it had before modes existed. A save from before phase 4 loads as a Normal game.
- Best scores are kept separately for Normal, Easy and each day of the daily challenge. Settings (sound, theme and the mode last played) also have their own key. A broken game save therefore never loses any of these.
- Opening the app resumes the game in progress. A finished game clears the save, and the next visit starts a new game.
- **A save that won't load** (corrupt, or from a version that can't be read) starts a new game with a short notice. The best score is kept.

## 8. Sound

- Sounds are made in code with Web Audio, with no sound files (as in Jigsaw):
  - a soft tick when a piece is placed
  - a chime when something clears, rising in pitch with the combo size
  - a brighter sparkle for a streak or a board clear
  - a low tone at game over
- Sound is on by default and the switch is in the menu.
- Audio starts on the first touch, as browsers require.

## 9. Technology

- **Vite + TypeScript**, with Vitest unit tests and Playwright end-to-end tests, the same as Disc Drop and Jigsaw.
- **Rendering (builder's call): Canvas 2D** for the board, the tray and the dragged piece, drawn at the screen's device pixel ratio so it stays sharp. 81 cells and three pieces are trivial to draw each frame during a drag. The score, banners, menu and cards are HTML over the canvas.
- **Code layout (builder's call):**
  - `game/`: pieces, board, placement, clearing, scoring, deal, game over. Pure functions with no DOM, fully unit tested.
  - `state/`: save and load.
  - `render/`: canvas drawing and animation.
  - `ui/`: input, HUD, menu, cards.
  - `audio/`: sounds.
- **Test hook:** in development and test builds only, `window.__snapnine` can set the board and the deal, so end-to-end tests are repeatable. A test confirms the hook is missing from the production build (as in Jigsaw).
- **Home-screen app:** a web-app manifest, icons and Apple meta tags, so "Add to Home Screen" opens full screen on iPhone, iPad and Android.

## 10. Testing

- **Unit:**
  - every piece orientation (§3.2)
  - placement rules at the edges and in corners
  - clear detection for rows, columns and boxes, including overlaps
  - every scoring rule, including the worked example in §5
  - the streak counter across deals
  - the board-clear bonus
  - game over with one, two or three pieces left
  - the same seed giving the same deal
  - the save round trip, and broken-save handling
- **End-to-end (Playwright):**
  - **Browsers:** Chromium, Firefox (Steve's desktop browser), WebKit with iPhone emulation, and WebKit with iPad emulation.
  - **Flow:** drag a piece from the tray onto the board → ghost and clear highlights → let go → clear and score → a drop that doesn't fit goes back to the tray → a new deal after three pieces → game over card → Play again → reload mid-game, and the state is unchanged.
- **Real phone check** before each release:
  - thumb dragging and the lifted-piece gap
  - no page scroll or zoom
  - Add to Home Screen

## 11. Hosting

- The game is served at `https://snapnine.aws-playground.net`. This is the same setup as Disc Drop and Jigsaw:
  - a private S3 bucket `snapnine-aws-playground` (eu-west-2) behind CloudFront with OAC
  - an ACM certificate in us-east-1
  - Route 53 A and AAAA alias records
- The shared `ClaudeCodeGames` IAM policy already covers the bucket name and the subdomain, so Steve doesn't need to change IAM.
- When the DNS record is created, wait with `aws route53 wait resource-record-sets-changed` before anything looks the name up. Otherwise "not found" can be cached for 15 minutes, as happened with Jigsaw.
- `scripts/deploy.sh` is copied from Jigsaw: hashed `assets/` cached for a year, `index.html` with no-cache, and no invalidation needed.

## 12. Phases

1. **Core game and first deploy:**
   - board, pieces, the random deal, dragging with ghost and clear highlights, clearing, scoring, game over, Play again
   - the block and board look from §6 (raised, bevelled blocks and a sunken board), so the depth can be judged on a real phone from the start
   - unit tests for all of `game/`, and the basic e2e flow
   - AWS setup and the first deploy, so Steve can try it on a real phone early
2. **Look and feel:**
   - the rest of the visual style (background, HUD, cards), tuned after Steve tries phase 1
   - the lift, settle and burst animations
   - clear animations, the score count-up, the "+N" pop, combo and streak banners
   - sounds
   - the larger-screen layout
3. **Saving and release:**
   - resume, the best score, settings and menu, How to play, the broken-save path
   - the home-screen app
   - e2e on all four browser setups, and the real phone check
4. **Themes, difficulty and the daily challenge (Steve chose all three):**
   - the four colour themes (§6.1)
   - Normal and Easy (§3.4)
   - the daily challenge (§3.5)
   - a save slot and a best score for each mode

## 13. Decisions log

- 2026-12-27 (Steve):
  - The name is **SnapNine**.
  - The player can't rotate pieces.
  - The deal is random for now; a difficulty strategy may come in a later phase.
  - The scoring in §5 is agreed. A streak means 3 or more clearing placements in a row, with each placement counted separately.
  - Mobile first, held upright, with room for larger screens.
  - Extras agreed: sounds, clear animations, best score, resume.
  - No undo.
  - Claude creates the local and remote repos.
- 2026-12-27 (builder's call):
  - The deal picks the piece type first, then the orientation (§3.3).
  - Canvas 2D for rendering (§9).
  - Colour themes and a daily challenge go to phase 4 unless Steve wants them sooner.
- 2026-12-27 (Steve, spec review):
  - The spec is approved.
  - The game should look polished and engaging, with depth to the blocks. §6 now describes raised, bevelled blocks on a sunken board, and they're built in phase 1.
- 2026-12-27 (Steve, after trying phase 1):
  - A board full of colours was confusing: the colour meant nothing once a piece was placed.
  - Placed blocks now fade into one calm board colour, and only the pieces in play are coloured (§6).
- 2026-12-27 (phase 2, builder's calls):
  - "+N" rises only from clears; a placement that clears nothing just counts the score up. Large totals (50+) pop bigger and in orange.
  - One banner per move lists, most exciting first: Board clear!, Combo ×N, Streak N, New best!. "New best!" appears once per game, when the old best (if there is one) is first beaten, and the ★ chip turns gold.
  - Cleared blocks throw out small fragments in the clearing piece's colour (fewer per block on very big clears).
  - At game over the board greys out in a wave from the top before the card appears.
  - The tray sits on a soft glass shelf.
  - A 🔊 switch sits in the header now, beside ↻. The phase 3 menu will hold it too.
  - Sounds: a light tick on pick-up, a soft thock on landing, a low bump when a drop doesn't fit, a rising pentatonic chime on clears (higher and longer with bigger combos), a sparkle for streaks, board clears and a new best, and two falling tones at game over.
  - Larger screens: cells go up to 80 px (was 64), and the header is sized to line up with the board and tray.
- 2026-12-27 (phase 3, builder's calls):
  - The header is now ⚙ · score · ★ best. The menu holds the sound switch, How to play and New game; the ↻ and 🔊 header buttons from phase 2 have moved into it.
  - New game asks first only when a game is in progress, in a card in the game's own style (not the browser's confirm box). Escape or a tap on the dimmed background closes a card.
  - The best score is saved the moment it is beaten, not only at game over, so abandoning or restarting a game can't lose it. The save also keeps the best score from when the game began, and whether "New best!" has been shown, so both still work after a reload.
  - A brand-new game is saved at once, so a reload can't re-roll its first deal.
  - A save that won't load is replaced by a new game, with a short notice. The best score and settings are untouched.
  - The home-screen app has a full-bleed icon (four raised blocks inside the maskable safe zone), drawn from `public/app-icon.svg` by `scripts/make-icons.mjs`. The manifest asks for portrait.
- 2026-12-28 (Steve): phase 4 is colour themes, two difficulties (Normal as it is, and Easy), and the daily challenge.
- 2026-12-28 (phase 4, builder's calls):
  - Normal, Easy and Daily are three modes, picked in the menu. Each has its own saved game and its own best, so Easy scores never mix with Normal ones.
  - Easy is described in §3.4, the daily challenge in §3.5 and the themes in §6.1.
  - In the menu, How to play and New game now sit side by side.
  - Fixed a phase 3 bug: on the game-over card, "New best!" and the big score were greyed out by a more general rule. They now show in orange and the accent colour, as intended.
  - Switching games while the game-over wave is playing cancels the card, so it can't appear over the new game.
- 2026-12-28 (Steve, from player feedback): add an option for placed blocks to keep their colour, giving a multi-coloured board. It is the "Keep colours" switch in the menu, off by default, so the calm one-colour board stays the standard look.
- 2026-12-29 (Steve): three new piece types: a diagonal pair (2 orientations), the S/Z (4) and the C (5 blocks, 4). This replaces the original "no diagonal or S/Z shapes" rule.
- 2026-12-29 (builder's calls):
  - The new types get three new colours: lime, cyan and magenta.
  - Normal picks among all 12 types equally. Easy treats the C like the other five-block shapes, at half weight.
  - Because Normal now chooses from 12 types, every seed deals differently from before, including the daily challenge. A game in progress keeps the pieces already in its tray, and later deals use the new mix.
