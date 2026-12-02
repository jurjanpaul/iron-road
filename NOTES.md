# Magnate of the Iron Road: notes for picking up the work

A browser remake of the original **Railroad Tycoon (1990)**, the first one, not its sequels.
Name: Magnate of the Iron Road (since 30 November 2026; before: Iron Horse 1830, and JP once floated "Mogul of the Rails").
Internal names keep the old one, so saves and settings survive: localStorage keys `ironhorse:*`, `window.__ironHorseHelp`,
`window.__ironHorseAutosaveSeconds`.

## Commands

```sh
npm install
npm test            # unit tests (node:test), a few seconds
npm run build       # bundles everything into dist/index.html (one self-contained file)
npm run e2e         # builds, then runs every browser test in test/e2e (about 8½ minutes)
npm run e2e -- save news       # only the browser tests whose names contain these words
npm run e2e:changed # only the browser tests covering the files changed since the last commit (test/e2e-areas.mjs;
                    # a change at the heart of the game runs them all). While working: unit tests + e2e:changed;
                    # the full e2e once before publishing.
# Browser tests start games directly (window.__boot, past the title screen) on a small generated map (100×70),
# unless they are about a real map; two at a time, the slowest first (timings in test/.e2e-times.json).
node test/visual/<name>.mjs    # screenshot scripts: write PNGs to shots/ to look at
```

The browser tests need Chrome at `/usr/bin/google-chrome` (headless, with SwiftShader WebGL). The setup is in `test/browser.mjs`.

## Layout

- The rules, one module each; `src/game.js` is the one entry point the rest of the code (and the tests) import from:
  it holds `createGame` and `advance` (each day the trains run; each month and year the economy, rivals, towns
  and books move on) and re-exports the others' public names.
  - `src/rules.js`: the tables: station types, engines per era, scenarios, costs and limits, improvements, clock.
  - `src/company.js`: who is who (owner 0 is you, rivals 1…: `rivalOf`, `stationsOf`), `spend`, `announce`.
  - `src/stations.js`: placing, naming, upgrading and improving stations; waiting cargo; fares; `mainStation`.
  - `src/trains.js`: buying, refitting, routing, running, loading and unloading trains; speed; upkeep.
  - `src/construction.js` (laying and tearing up track), `src/growth.js` (towns and industries), `src/finance.js`
    (yearly costs, book value, bonds).
  - Small shared helpers: `src/format.js` (`esc`, `formatMoney`, `cash` in the game's currency),
    `src/grid.js` (`distance`, `nearest`).
- `src/rivals.js`: rival railroads. Includes:
  - an earnings model, since rival trains are not simulated;
  - expansion and links;
  - rate wars and 18-month bans;
  - control and Operate Railroad.
- `src/stocks.js`: shares, the 10% broker fee, tender offers, takeovers and share-price history.
- `src/save.js`: saves (localStorage only). The map is regenerated from its seed and only the differences are stored. Saves carry `SAVE_FORMAT` and `GAME_VERSION`. When saved state changes shape, bump `SAVE_FORMAT` and add a migration. Older saves were dropped on purpose (`MIN_SAVE_FORMAT`).
- `src/maps/real.js`: builds real maps from a description (coast, lakes, rivers, ranges, towns, coal, iron).
  `src/maps/gb.js` (Great Britain, 6 km squares), `src/maps/us.js` (eastern United States, 11 km squares,
  Lake Michigan to the Atlantic, the St. Lawrence to Georgia) and `src/maps/eu.js` (Europe in 1900, 12 km squares,
  293×261: Ireland and Lisbon to Moscow, Sicily to Trondheim; for computers, too big for phones). Data from
  `scripts/extract-real.mjs us|eu` (Natural Earth; natural lakes only, major rivers; Europe thinned to 0.05°).
- **Drawing resolution** (`bakeScale` in `src/render/chunks.js`): on a phone or tablet (coarse pointer, or
  `deviceMemory` ≤ 4) the landscape gets 150 MB; a map that needs more is drawn at 0.75, 0.5 or 0.25 resolution
  and stretched to size (Europe: 0.5, ~78 MB; the US map, ~130 MB, stays sharp). Computers: always full.
  Sharp pieces (`src/render/sharpen.js`): when zoomed in so the coarse picture looks blurry, the pieces in view
  are painted again at full resolution (`paintPiece`, a generator: ~6 ms of painting a frame) and shown on top;
  at most 12 (~50 MB), the least recently seen freed at once (texture destroyed, canvas emptied). Start-up and
  sharp pieces share `paintPiece`, so a phone's sharp piece is pixel-for-pixel a computer's (tested).
- **The landscape never changes** (`src/render/landscape.js`): each piece is uploaded to the GPU and its canvas
  freed at once (no copy in memory: 78 MB less on a phone in Europe); not garbage collected by PixiJS (it could
  not upload it again); after a lost GPU context (`webglcontextrestored`) every piece is painted again
  (`terrain.repaint`). Industries are still painted into it (they don't change yet; if they ever do, draw them
  on top like towns).
- **Small islands** (under 1.5 squares², e.g. the Wadden islands at 12 km a square): no land squares; their outlines
  (Natural Earth gives them 4–9 points) smoothed (Chaikin ×3) into `world.islets`, and painted by the same per-pixel
  painter as the mainland (`groundRows`): a signed distance to the nearest island's outline (`isletField`: on a grid of
  8×8 points a square near islands, read between them) is taken where it says land more than the shore does, frayed
  finely (the mainland's coarse fraying would shred them), with a narrower beach and a quickly deepening sea around
  them. Left out of `refineShore`, which had made pale specks on the sea near them. Applies to all real maps (EU 151, US 71, GB 18 such islands).
- **The Netherlands, 1839** (`src/maps/nl.js`, 2 km a square): 135×158, the box just
  around the country (`NL_BBOX`), towns and industry beyond it left out, the Sloe's strait extended to its mouth. (The
  coastline data covers more, from Ostend to Emden and to Liège and Cologne: `NL_GEO_BBOX`.) Natural Earth's coastline is too coarse at this scale, so the
  coast is OpenStreetMap's (geo-maps `earth-seas-100m`, ODbL: credited in the map's blurb), cut out by
  `scripts/extract-real.mjs nl … <earth-seas-100m.geo.json>` as `seas` (the sea) and `land` (islands, holes in it).
  `real.js` takes such a map as land (here: a frame round the map), seas cut out of it and islands put back
  (`def.seas`, `def.isles`; `coastOf` gives the shore: land edges not under a sea, sea edges over land, island edges).
  Today's coast is turned back to 1839's by hand, approximately: the Zuiderzee open (no Afsluitdijk, Flevoland,
  Noordoostpolder, Wieringermeer; Urk and Schokland islands, Wieringen too), the IJ an inlet to Velsen, the
  Haarlemmermeer a lake, the Delta open (Haringvliet, Hollandsch Diep, Volkerak, Krammer, Grevelingen, Veerse Gat,
  Sloe, Kreekrak; the narrowest kept open as straits, so Walcheren, Zuid- and Noord-Beveland, Schouwen-Duiveland and
  Goeree-Overflakkee are islands). Rivers that rise off the map or whose outline begins at sea still flow on it
  (`def.riversEnter`). 1839 towns (Ruhr towns still small), coal at Liège, Aachen, Kerkrade and in the Ruhr valley,
  ironworks (Cockerill at Seraing, the Gutehoffnungshütte, Hörde, Ulft); guilders (ƒ); the British roster (the first
  Dutch engines, De Arend and Snelheid, were British-built Patentees); Dutch rivals and suggested company names.
- **No train across the sea** (`separateCoasts` in `src/maps/real.js`): at 12 km a square an island's land squares
  could touch the mainland's across a narrow strait (Sicily at Messina, the Danish islands, Euboea). Each land square
  belongs to a coast (the smallest coastline ring around its centre, `world.coastOf`); where squares of two coasts
  touch, side by side or diagonally, the smaller coast's square becomes sea, until none do. Islands left with no
  squares join the small islands. Straits within one coastline are drawn in per map (`def.straits`: the Bosporus and
  the Dardanelles), a channel 1.5 squares wide whose sides count as shore. Where a railway crossed by the map's start
  the island stays joined (`def.joined`: Anglesey, the Britannia Bridge of 1850, on the Europe map only). A square or
  two cut off from its coast becomes sea too; squares made sea are painted as open water though the outline says
  land. Games made since only (`straits: true` in the world spec): EU 81 squares to sea, GB 19, US 15.
- **Towns** (`src/render/towns.js`) are drawn on top of the landscape from an atlas of town-square pictures painted
  once (3.2 MB at 3× resolution): 16 designs per town size and 3 town centres per size 2 and 3, roof colours dealt
  from an even deck. Each town square gets the design its position picks (`tileRng`, so always the same), on a
  soft trodden patch; streets are lines between neighbouring squares. A town that grows is built again; squares it
  grew onto get a patch of the ground's colour first (`terrain.groundAt`, recorded at bake time) to hide forest,
  except on rivers. The minimap gets a dot per town square (`miniTown`).
  A game's `worldSpec` is `{ map, vary }`: `vary` (random per new game) shifts town sizes and which pits and
  ironworks are open, and moves the farms; the land never changes. Without `vary` a map is always the same
  (test/vary.test.js pins Great Britain's). A seed without a map gives `generateWorld`'s small made-up map, with the
  `small` economy: for unit and browser tests only.
- `src/world.js`, `src/track.js`, `src/trackshape.js`, `src/economy.js`: the generated test map, pathfinding, track shapes, cargo.
- `src/render/`: PixiJS v8 drawing. `scene.js` holds the layers, track, stations, labels, overlays and the frame loop;
  its parts: `camera.js` (zoom, pan, what's in view), `input.js` (taps, drags, pinches, wheel), `train-sprites.js`,
  `effects.js` (smoke, clouds, floating revenue), `sharp-layer.js` (phones); drawing helpers in `vehicles.js`,
  `buildings.js`, `paths.js`, `text.js`, `textures.js`; `units.js` has `S` (pixels a square).
  - Destroy removed drawings with `{ children: true, context: true }`, or GPU memory leaks.
- `src/ui.js`: the frame around the map (toolbar, focus and following, keys, clicks, pop-ups, news, the tick); its
  parts in `src/ui/`: `panel.js` (views of what is in focus), `map-tools.js` (track, stations, removing; previews and
  checks), `places.js` (links to stations, towns, railroads), `trains.js` (Trains pop-up, retiring), `game-menu.js`,
  `finances.js`, `train-dialog.js`, `news.js`, `minimap.js`, `bottom-sheet.js`, `common.js` (money, chips, …).
- **The same game, every time** (`test/golden.test.js`): a fixed ten-year game on the test map and on Great Britain
  must end in exactly the same state (a fingerprint of money, stations, trains, rivals, news, shares, track). Guards
  refactoring; after an intended rule change, check the change and put the new fingerprints in (the failure says which).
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
- **Control:** a controlled railroad (Operate Railroad) acts only on your orders and never fights rate wars with you. In its Build track form From and To start empty (Order disabled until both are chosen) and are emptied after each order, built or not; the outcome stays shown under it. **Rival railroads' names are links** to the railroad's main station (`mainStation`: the station that earned it most, `station.earned`: half of each fare where picked up and half where delivered, for your trains and the rivals' modelled traffic; ties and the start: the oldest). `companyLink` in ui/common.js; the news linkifier knows company names too. Your own railroad's name is never a link; nor is one without stations. Not links: the share chart's legend, who holds the shares, the takeover confirmation, names in buttons. A station's panel shows **Earned so far** (`station.earned`; a plain item between Trains calling and Improvements, after Accepts for a controlled railroad's station) for your stations and those of a railroad you control.
- **Stations:**
  - Every station starts as a depot and is upgraded.
  - A station never turns after it is built. The one exception is a first station built on bare ground: it turns once, to the first track laid from it.
- **Engine shops:**
  - The first station gets one free; elsewhere one costs $100,000.
  - A new train is built at the shop nearest along the track to its first stop, and runs empty to that stop.
- **Running costs**, as in the original (see `src/game.js`, `src/climate.js`, `src/economy.js`):
  - cars cost $5,000 each; a refit charges only for cars added; an old train can get a new engine;
  - train maintenance = engine + $500 per car + wear; wear grows each year, twice as fast without a shop;
    a train that called at an engine shop or Maintenance Shop ($25,000) that year pays a quarter;
  - station upkeep by size (depot $2,000, station $3,000, terminal $4,000), plus hotels and restaurants;
  - 12% interest on negative cash at the year end;
  - freight rates fall over the decades (the original's divisor: half by 1880);
  - rates are scaled (`RATE_SCALE`) so a good train pays for itself in one to three years (`test/balance.test.js`).
- **Dialogs and the clock:** the game goes on while a dialog is open (Buy a Train, Trains, Finances, the news); only
  the Game menu (save, load) pauses it (`openModal(…, { pause: true })`, `st.modalPauses`). News that comes meanwhile
  waits until the dialog is closed. When the cash changes, what can be paid for shows at once (`tick` →
  `tools.cashChanged`, the dialog's `body.live`): the route surveyed turns from red to yellow (and back), a new
  station's site likewise, Buy a Train's footer (price, button, "not enough cash"); the side panel already redraws
  twice a second. The Finances dialog (every view: Company, Stock market, Take over?, Operate) is kept up
  to date too, as often as the panel: each view is a function giving its html, and `patchSheet` (`src/ui/common.js`)
  redraws only the elements that changed, so a share chart being read is left alone (and rewired when it does change);
  not while a select has the focus; a note shown under it stays.
- **The automatic save** (`ui.js`, `saveGame(…, { auto: true })`): every 3 minutes of play (if anything changed) and
  whenever the page goes out of sight (`visibilitychange`, `pagehide`), into one slot of its own (id `auto`, replaced
  each time, listed first as "Continue where you left off"); removed when the game is over. Saves made by hand are
  kept apart. A new game's map is remembered as it was (`rememberFresh`), so the first save doesn't draw it again.
- **Track in blocks** (crash log from JP's iPhone, NL 1862, 957 track squares: GPU buffers +20 MB at nearly every track
  change, 264 → 493 MB in ten minutes; not reproducible in desktop Chrome, where one big track buffer only doubles): the
  track is drawn in 16×16 blocks (`TRACK_BLOCK`, three layers: ballast, sleepers, rails), each redrawn only when its
  signature (tiles, owners, colours) changes, old drawings destroyed with their context; stations redrawn only when
  type/angle/improvements/colour change. `scene.redraws()` for tests (test/e2e/redraw.mjs). The crash log counts each
  canvas once (it counted every `getContext` call).
- **Less memory on phones** (November 2026, while hunting crashes on crowded maps): the landscape budget counts the
  mipmaps (a third more; `MIPMAPS` in `chunks.js`), so the US (and the Netherlands of saved games) are drawn at 0.75 on a phone too
  (sharp pieces when zoomed in); no MSAA on phones (`createScene(…, { antialias })`); a city spreads no further than
  20 squares (`CITY_MAX_TILES` in `growth.js`: the best-served ones had swallowed whole countries over the decades;
  a saved game's larger towns stay as they are). Measured in desktop Chrome made to act like a phone (crowded games
  of 12 and 30 years): no leak (town rebuilds, track and station redraws, revenue texts all leave nothing behind).
- **The crash log** is gone (1 December 2026: the crashes are solved). What stays is its memory counter
  (`src/gpu-memory.js`: the graphics card's buffers and textures, counted by wrapping WebGL's calls before PixiJS
  starts, and the live drawing canvases), which the redraw test watches for leaks. The old log's two localStorage
  entries are cleared at start.
- **The panel** (2 December 2026): a dark deck (Trains/Finances/News, minimap, tools) over a folder lying on it;
  the folder's tab (`#focus`) names what is in focus, the cash on the deck beside it; the details scroll behind a
  window in the folder's cover (`.folder > .scroll`), a shadow under its top edge once scrolled. The details no
  longer repeat the name (the tab has it; the station tool's price is in the tab's small line). Folded on a phone,
  the panel reaches down to the tab. Button rules: gold fill finishes a task (Begin, Buy train, Apply, Save
  game); brass (`.btn.brass`, an engraved plate) for ordinary actions (Change route & cars, Issue/Repay a bond);
  an outline for leaving (Close, Keep it, the newspaper's Close); red for what can't be undone. One look for what
  is chosen: a gold outline with a light wash (the tool, the speed, the engine card, the map on the start page, the
  Help's current chapter); the Finances tabs stay folder tabs. Nothing that can't be pressed is outlined (cargo
  chips have none).
- **Dialogs scroll as a whole page** (`#modal`, `#help`): the sheet at its full height, the screen behind it
  scrolling, all of the sheet moving together (its ? and ×, heading and footer: the user wants nothing detached
  from it). Only in the help do its bar (Back, ×) and the contents beside the page stay put; and an action's note
  in a dialog stays at the bottom of the window.
- **Help** (`src/ui/help.js`): a book over everything (z-index 45), opened by a **?**: on the title screen, at the top
  of the game (`#help-btn`) and in every dialog's head (`openModal(…, { help: 'chapter/section' })`, or
  `body.helpTopic()` where it depends on the view, as in Finances). A dialog's ? opens its own chapter; closing the
  help goes back to the dialog. The game waits while it is open (`st.helpOpen`); Esc closes it first. Contents on the
  left (behind a Contents button on a phone), Back, links between chapters (`href="#chapter/section"`), previous and
  next. **Not part of the page:** the chapters are `help/chapters/NN-id.html` (an `<h1>`, sections `<h2 id>`,
  pictures `img/name.webp`) and the screenshots `help/img/*.webp`; the build writes `dist/help/content.js` (a script
  setting `window.__ironHorseHelp`, so it loads from disk too; pictures get their sizes) and copies the pictures
  (`scripts/help-bundle.mjs`): loaded the first time the help opens. Publish them with the page (index.html,
  help/content.js, help/img/*). Screenshots: `node scripts/help-shots.mjs [names…]` (after `npm run build`) plays staged
  games and writes them; retake after the look changes. `test/help.test.js` checks every link, picture and topic.
- **Steering track by touch:** after the first (preview) tap, each tap on another square makes the previous one a
  waypoint (`st.via`); the route goes through them (`routeVia` in `src/track.js`: leg by leg, each leaving within
  45° of the way the last one arrived, except at a station), marked with rings. Tapping the last square again
  builds; tapping any square on the route shown cuts it back to there: the route up to it kept exactly as it was (`st.fixed`, `routeStart`; `routeVia` goes on from it as a `prefix`), the waypoints after it and the last square dropped, so the end can be reshaped without starting over; the railhead or lifting it clears them. A mouse click builds at
  once, as before.
- **Routes:** 2–9 stops (`MAX_STOPS` in `src/rules.js`); the original allowed four. A station may come more than once
  (A, B, C, B), never twice in a row, nor last when it is first (after the last stop a train goes back to the first by
  itself): `routeProblem` in `src/trains.js`, checked when buying, refitting and setting a route. A station dropped
  from routes (a lost rate war) leaves them tidied (`tidyRoute`: same stops side by side merged). The dialog shows the
  route as a numbered list, each stop removable; a station's button adds it again and shows its places (2 · 4).
- **Economic climate:** Panic, Recession, Normal, Prosperity, Boom, changing along the original's paths
  (a boom always ends in a panic), each lasting at least six months. It changes cargo supply, track costs (−33% to +33%), bond rates
  (6% to 2%, plus 1% per bond) and share prices, and each change is front-page news.
- **Suggested track routes** (`findBuildPath` in `src/track.js`) weigh length ($10,000 a square), bends
  and crossings as well as building cost, so they run nearly straight. Rivals and you build with `reuse`:
  follow their own track and branch off with smooth forks, avoiding crossings. Trains may reverse at any
  station on their way, so a branch is reachable from either direction.
- **Book value** (`bookValue` in `src/game.js`): cash − bonds + what the railroad still has, at what it
  cost: each station's `cost` (placement, upgrades, improvements; a first engine shop is free), each train
  (engine price + $5,000 a car) and each stretch of track (`world.trackValue`, one slot per square and
  direction N/NE/E/SE, set when built; only stretches still there count) + other railroads' stock at
  what selling it would fetch; treasury stock not at all. So retired trains, replaced engines, dropped
  cars, torn-up track and lost stations are written off by themselves. The share price heads for book
  value + 4 years' profit, × the climate. 
- **Side panel:** Cash and the focused item, then one row of three buttons — Finances ›, Trains ›, News ›
  — each opening a pop-up. The Trains pop-up lists every train (route, this year's earnings, upkeep in red
  when it lost money last year, age); a train or a station in it comes into focus and the pop-up closes.
  Finances uses folder tabs (Company / Stock market). Focusing anything scrolls the panel to the top.
- **Maps:** three real maps, Great Britain (its own engines, pounds sterling), the eastern United States, and Europe 1900–2000 as in the original (pounds; `LOCOS_EU` steam to TGV, with electric and diesel `traction`: no tender or smoke); town sizes and industry vary a little each game. A fantasy-map option may come later (not now).
- **Eras:** `SCENARIOS[id].startYear` (1830, Europe 1900) sets the date, the first bond and `g.startYear`; freight rates fall from it (`rateFactor(year, first)`, the original's formula). **Europe's pace:** its calendar runs at a third (`clock: 1/3`, `daysPerSecond`) and speed rises with √mph from the S 3 (`mphFrom: 56` in `trainSpeed`; TGV ≈ 1.7× an S 3), and every train runs at half that (`trainPace: 0.5`: patience; fewer trips a year, so less income than elsewhere); an S 3 covers about half a square a second at Play. **Trains pop-up:** under each train's name its picture, `trainArt` (src/render/carart.js): side-view wagons showing their loads, the last on the left, coupled on behind the engine (`locoLeft` crops the engine picture to the back of its tender). **Following:** a train in focus is always followed (`select` → `follow`), through zooming (buttons, wheel, pinch), until the map is dragged (scene `panStart`) or tapped; tapping the focus box follows a focused train again; no Follow button. In the Trains pop-up the drawing (`.train-pic`) does what the name does. Steam engines stand on frame plates (`framePlate` in locoart.js). Other maps: speed ∝ mph, clock [0, 3, 7] days a second.
- **Each map its own economy** ( asked for: "more types of resources and
  wagons like in the original, regional specialities, interdependencies that make historical sense"; JP chose the
  proposal as is, chains like the steel mill, storage like the original). `ECONOMIES` in economy.js: per map `cars`,
  `industries`, what `towns` buy (size 2, size 3); `small` (5 cargoes, cities buy steel) for the generated test
  map. `INDUSTRY[t]`: `name`, `kind` (`producer`: `yields`, and some `grows` on a delivered cargo, farms on fertiliser; `mill`: `takes` + `makes`; helpers `isMill`, `yieldsOf`, `usesOf`, `industryName`, `industryPlural`). A mill: local input first (up to
  `converterCapacity`, in INDUSTRY's order, so salt→chemicals→goods works in one area), and `convertDelivery` turns
  each delivered load into a product load; `carried` (growth) goes to the mill nearest the station
  (JP agreed: split over the area's mills, clustered mill towns never reached 12 loads each). Steel goes to factories (goods for cities) on every new map. Sites per
  map (`def.sites`, each `[lat, lon, place]`: industries named for their real place) and `def.scatter` (forests, sheep,
  dairy...), placed by real.js `placeIndustry`; with variation each site open 3 in 4 but every type
  kept. `def.opens` (US oil wells and refineries: 1859): not in `industryAt` till `openIndustries` (each new year), which
  moves one onto the nearest free square if a town took it, refreshes stations, announces it, and adds an event to
  `g.events` (what the screen has yet to show; not saved) for the scene (`openIndustry`: landscape `repaintAt`, sharp layer `forget`, effects `reopen`; markers hidden till open).
  Drawings: src/render/industryart.js (`PAINT`, `CHIMNEYS`), badges in buildings.js (glyph on the product's colour),
  wagons in carart.js (van/open/flat/tank kinds; oil in 1860s twin tubs, wine in casks) and vehicles.js. Cold Storage
  (food, grapes, beer); Goods Storage keeps all bulk freight; improvements keeping nothing this map carries are not
  offered. Gallery to look at all pictures: `node test/visual/gallery.mjs` → shots/gallery-*.png.
- **Rate wars never end silently** (JP: a war over Maastricht vanished after a takeover). `endWar` (rivals.js) announces
  every early end with its reason (station changed hands, challenger has no station left, peace when you come to control
  the defender; takeovers announce their ended wars too) and drops the station from your routes if you were the
  challenger. The challenger fights from its station nearest the contested one each month (`w.stations[0]` updated),
  not the one recorded at the start.
- **Fertiliser and chemicals; suppliers beside mills; cargo help** (JP: missed chemicals and fertiliser from the original;
  breweries without hops nearby make no historical sense; Help must list every cargo with its producer's tile and its
  wagon; fare classes must be in Help). Proposal accepted: `fertiliserworks` (chemicals or `nitrate` → `fertiliser`) on
  gb, eu, nl; ports land what the region carries (catchment filters supply by `eco.cars`); Europe gains salt and
  chemical works; farm types with `fertilise` accept fertiliser, `convertDelivery` credits the nearest one
  (`ind.fertilised`), 12 a year → it expands (growIndustries). JP chose "inputs near every mill": `besideMills`
  (real.js) puts a supplier within 2 squares of each mill that has none (not US cotton mills, factories, refineries,
  fertiliser works), named for the mill's `place`. Help pictures of every wagon and industry square:
  `node scripts/cargo-pictures.mjs` → help/img/wagon-*.webp, works-*.webp; the chapter's tables (wagons
  with class and pay; from and to; mills; fare classes) come from `node scripts/cargo-tables.mjs` (paste them over
  the old ones when the economy changes); each fact once (JP: no repeated explanations, narrow tables for phones).
  Tables sorted alphabetically; the wagons table has a Maps column (US, GB, NL, EU, all); each map's trade is told as
  prose under "Historical background" at the end, not a table. No "as in the original" on subject pages (JP: only the
  differences chapter compares). Pay = per square against passengers (100); classes as in the original: mail 130, fast freight 100–113,
  passengers 100, slow freight 75–95, bulk 55–73.

## Open ideas (not agreed; ask before doing)

- Union stations when building into a controlled railroad's station.
- The annual report subtitle uses "… & Western" rather than the company name.
- Half-resolution terrain on phones.
- A pop-up for the station's improvements, and count badges on the Trains/News buttons (proposed in the mock-ups, not chosen).
- One ban covering all rate wars, rather than one per station.
- A different map sprite for each engine (a nice-to-have for later).

## Saves and compatibility (cleanup of 29 November 2026)
- Before publishing, JP chose to drop every layer that kept older saves loading: the world-spec flags `islets`,
  `straits`, `snug` and `chains` (now always on), the five-cargo economy of old games (kept, as `small`, only for the
  generated test map), the larger first Netherlands map, the books estimated for format-6 saves and the old
  migrations. SAVE_FORMAT 8 = MIN_SAVE_FORMAT: older saves are refused as too old, with that message.
- For the future: a save keeps its own towns and industries and the grids marking their squares (save.js `VARIED`:
  what `vary` picked at the start; SAVE_FORMAT 9, 29 November 2026, JP: "strange that we did not run into this
  before" - the flags above were exactly that), and of the rest only what differs from the fresh land, built again
  from the map's fixed seed (the land is the same with any `vary`: checked). So changing how variation works (open
  sites, town sizes, scattered industries) leaves saves alone; only a change to the land itself (coasts, relief,
  rivers), or to the shape of saved state, needs a new SAVE_FORMAT with a migration (MIGRATIONS, AFTER).
  test/vary.test.js pins Great Britain's land and test/golden.test.js ten years of play. Save sizes: a new game about
  12 KB (was 2.5), ten years about 21-24 KB (was 20-23).
- Company numbers: `YOU` (world.js) is your railroad (0), rivals are 1…; `NO_OWNER` (255) on unowned squares.
- Where a station may go: `stationProblem` (stations.js), the one rule for placeStation, the Station tool and rivals
  (`canPlaceStation`: the same without "on your own track").
- Rivals: rivals.js (building, the unseen trains, trading), ratewars.js, operate.js (railroads you control);
  `controlledBy` in stocks.js.
- Industry names: `cattlefarm` (Cattle Farm; was `farm`), `port` (Port; was `harbour`). A delivered load an industry uses
  (`usesOf`): a mill's input, or what a producer grows on (`ind.fed`, was `fertilised`): one rule in `convertDelivery`,
  the catchment, the panel and the help tables. Help pictures `works-cattlefarm.webp`, `works-port.webp`.
- Different kinds of mill in one station's area that take the same cargo (chemicals: factory, fertiliser works) share
  each delivered load equally, both the product waiting at the station and the growth credit; within a kind, the
  nearest mill gets its kind's share (JP's choice, 29 November 2026: "split equally or distribute randomly, as long as
  it is consistent for both production and growth credit"). Before, the product came from whichever mill was listed
  first while the credit went to the nearest.

## Choosing wagons (29 November 2026)
- Buy and Refit dialogs: the train drawn as it will run (carart `carArt`, `locoBackArt`, last wagon added on the left),
  on one line: the pictures cropped to the band where they are drawn (`cropArt`, 20-76 of 80; a chimney overflows)
  and sharing the width by their own widths (flex), at most 0.9 px a unit. One × per kind (JP's choice), under its
  last-added wagon, a plain × (no circle), fixed in size: takes one of that kind off, as − does. Below it every wagon kind of the map, A to
  Z, with − (takes off the last one of its kind added) and +, pictures cropped too (22-76). Wagon order: as added
  (JP's choice; it has no effect in the game).
- Kinds that suit the route are marked (gold left line) with where they go; the others say why not. JP chose "mark
  them in one list" over a separate section, so nothing moves around. The rule: trains.js `routeCargo(g, stops)`,
  pairs of stops where a cargo is supplied (or made by a mill in the area) and wanted at another, the same rule as
  what a train loads (`deliverable`).

## Engines on the map (30 November 2026)
- Each engine is drawn on the map from its own look (locoart.js `LOCO_LOOKS`, the same as its picture in the dialogs):
  vehicles.js `drawEngine` (steam: boiler and bands, firebox, domes, bell, chimney by shape, cab or open footplate,
  cylinders, splashers, cowcatcher and lamp or buffer beam; the Grasshopper upright; electrics, diesels and the cased
  Class 05 by `shape`: body, side stripes, roof, pantographs), `drawEngineTender` (colour, size from `tender.w`, coal
  or logs). Lengths for spacing: `engineLength`, `tenderLength` (0 for electrics and diesels). Textures cached per
  engine id. To look at them all: `node test/visual/engines.mjs` (shots/engines.png).

## The title (30 November 2026)
- Title screen: Magnate and Iron Road the same width, "of the" (Playfair italic) between double rules that reach past
  them; sizes from one --r (cqw of the intro sheet), so it fits a 320 px phone; the rules scale with it too.
- The American 4-4-0 stands on the right-hand rule, running on the spot: locoArt(loco, { moving: true }) adds CSS
  animations (wheels turning at one speed along the rail, crank pins, coupling and main rods, a sliding crosshead,
  four puffs of steam per turn). It moves for everyone, "reduce motion" included (the user's choice: it is a game).
- The in-game box (game-title.js, shared): the same title, small, without the engine; cream words, brass rules.

## The map options (2 December 2026)
- The title's maps are stacked, one under another, each with a soft silhouette of its land on the right
  (title.js `outline`). The silhouettes are src/maps/outlines.js, generated by `node scripts/map-outlines.mjs` from
  each map as the game makes it (no seed: the real map), at 120 squares across, as one SVG path; rerun it when a map
  changes. Faded towards the text and at every edge by two masks (.map-art, .map-outline), so no straight edge shows.
  Sizes per map in style.css (Great Britain 150%, the Netherlands 115%: zoomed out, others 170% of the option).
- The OpenStreetMap credit is in the Help's credits only, not in the Netherlands' description.

## Borrowing, bankruptcy, stockholders, failing rivals (2 December 2026)
- Bonds (finance.js): no fixed maximum any more. `canIssueBond`: the next rate (climate's 2–6% + 1% a bond outstanding
  + 1% a bankruptcy) must stay under `BOND_RATE_LIMIT` 9%: 7 bonds in a boom, 5 normal, 3 in a panic (the original's table).
- `declareBankruptcy`: cash repays bonds (dearest first) while it can; half the rest (rounded down, the dearest) are
  cancelled; `g.stock.holders = {}`, shares 100,000; `g.bankruptcies++`. `trackBanned(g)` (no track for YOU in layTrack)
  until cash > 0 and no bonds. Finances: a confirmation view like Take over; "Declare bankruptcy…" small, red, right.
- Stockholders (board.js, `g.board = { mood, prices }`): judged at each year end after the report, from the third year.
  Price up and the 5-year average return positive: mood −1; up but average not positive: unchanged; down: +1. MOODS
  Pleased/Uneasy/Unhappy/Angry; angry → a 'board' gazette warning; another down year → `g.over` (fired), unless the
  treasury holds half the stock. The report keeps `mood`. The original judged every two years and doesn't document the
  rule; this is a reading of its manual. A passive player (one line) is thrown out after 6–9 years.
- Failing rivals (rivals.js): `r.lowMonths` counts months below `LOW_PRICE` 5; at a year end, after `LOW_MONTHS` 24,
  odds `DISSOLVE_ODDS` 0.5 (not one you control): `dissolveRival` ends its rate wars, marks its stations `gone`
  (stationAt cleared; skipped by stationsOf, mainStation, the renderer, minimap, places, siting and supply), removes its
  track, clears other rivals' stubs (`clearUp`; your track stays), and its holdings go back to the public. Station ids
  are positions, so gone stations stay in g.stations. No new rivals replace them (only three are ever chartered).
- New rivals (2 December 2026): at most `MAX_RIVALS` 3 in business. After the first three (SPAWN_DAYS), when one has
  gone (`g.rivalGone`: dissolved or taken over), a new one may be chartered after `NEWCOMER_WAIT` 360 days, with odds
  1/6 a month. Six names a map; then "New <name>". Colour: a free one of the three rival colours. A rival is not
  counted below 5 in its first `GRACE_DAYS` 720 (new ones dip while building, and healthy ones recovered).
