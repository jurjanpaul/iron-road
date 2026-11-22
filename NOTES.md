# Iron Horse 1830: notes for picking up the work

A browser remake of the original **Railroad Tycoon (1990)**, the first one, not its sequels.
Working name: Iron Horse 1830 (JP floated "Mogul of the Rails" as an alternative).

## Commands

```sh
npm install
npm test            # unit tests (node:test), a few seconds
npm run build       # bundles everything into dist/index.html (one self-contained file)
npm run e2e         # builds, then runs every browser test in test/e2e (about 8 minutes)
npm run e2e -- save news       # only the browser tests whose names contain these words
node test/visual/<name>.mjs    # screenshot scripts: write PNGs to shots/ to look at
```

The browser tests need Chrome at `/usr/bin/google-chrome` (headless, with SwiftShader WebGL). The setup is in `test/browser.mjs`.

## Layout

- `src/game.js`: the core rules: stations, track, trains, money, bonds, improvements, the calendar.
- `src/rivals.js`: rival railroads. Includes:
  - an earnings model, since rival trains are not simulated;
  - expansion and links;
  - rate wars and 18-month bans;
  - control and Operate Railroad.
- `src/stocks.js`: shares, the 10% broker fee, tender offers, takeovers and share-price history.
- `src/save.js`: saves (localStorage only). The map is regenerated from its seed and only the differences are stored. Saves carry `SAVE_FORMAT` and `GAME_VERSION`. When saved state changes shape, bump `SAVE_FORMAT` and add a migration. Older saves were dropped on purpose (`MIN_SAVE_FORMAT`).
- `src/world.js`, `src/track.js`, `src/trackshape.js`, `src/economy.js`, `src/maps/gb.js`: map generation, pathfinding, track shapes, cargo, and the Great Britain map.
- `src/render/`: PixiJS v8 drawing.
  - Destroy removed drawings with `{ children: true, context: true }`, or GPU memory leaks.
- `src/ui.js` and `src/ui/`: the side panel and the dialogs (finances, buy train, news, minimap, phone bottom panel).
- `src/title.js`, `src/saves-ui.js`: the title screen; the map is only generated after Begin.

## How JP wants to work

- **Red/green TDD:** write the failing test first.
- **Verify continuously:** unit tests, browser tests and looking at screenshots.
- **Ask first:** don't add unrequested features or behaviour changes. Confirm first (this happened twice, with UI "snapping" and with cloud storage).
- **Troubleshoot step by step.**
- **Keep everything passing:** publish only after all unit and browser tests pass.

## Design decisions

- **Look:** as good-looking as possible and respectful of the original, not EGA-retro.
- **Saves:** only the browser's localStorage. No cloud or account storage, ever.
- **Track and trains:**
  - No signals and no collisions.
  - Track may run diagonally, but trains never take a sharp corner.
- **Money and stock**, as in the original:
  - no personal money: railroads buy and sell stock with their own cash;
  - a 10% broker fee;
  - tender offers at twice the market price, only when the public holds none of the stock;
  - no compulsory bid at 50%;
  - treasury stock is not counted in net worth.
- **Rivals:**
  - Their trains stay invisible.
  - Rate wars start by laying track into a competitor's existing station.
  - The loser's line into the station is torn up, back to the next station or junction.
  - The loser waits 18 months before challenging that station again.
- **Control:** a controlled railroad (Operate Railroad) acts only on your orders and never fights rate wars with you.
- **Stations:**
  - Every station starts as a depot and is upgraded.
  - A station never turns after it is built. The one exception is a first station built on bare ground: it turns once, to the first track laid from it.
- **Engine shops:**
  - The first station gets one free; elsewhere one costs $100,000.
  - A new train is built at the shop nearest along the track to its first stop, and runs empty to that stop.
- **Maps:** a large map with towns far apart, plus a Great Britain map with realistic topography, its own engines and pounds sterling.

## Open ideas (not agreed; ask before doing)

- Union stations when building into a controlled railroad's station.
- The annual report subtitle uses "… & Western" rather than the company name.
- Half-resolution terrain on phones.
- One ban covering all rate wars, rather than one per station.
- A different map sprite for each engine (a nice-to-have for later).
