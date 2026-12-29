# Magnate of the Iron Road: notes for picking up the work

A browser remake of the original **Railroad Tycoon (1990)**, the first one, not its sequels. Published as a Claude
artifact (`dist/index.html` + `dist/help/`). Named Magnate of the Iron Road since 30 November 2026 (before: Iron Horse
1830); internal names keep the old one so saves survive: localStorage keys `ironhorse:*`, `window.__ironHorseHelp`,
`window.__ironHorseAutosaveSeconds`.

## Commands

```sh
npm install
npm test             # unit tests (node:test), a few minutes; includes test/tidy.test.js (ESLint, for names only:
                     # none undefined, none unused; eslint.config.mjs lists what a browser gives by itself)
npm run build        # bundles everything into dist/index.html, the help into dist/help/
npm run pack         # the build, and the self-hosted one from it (dist-standalone/)
node test/run-e2e.mjs                # every browser test (over half an hour: run it in the background)
node test/run-e2e.mjs save news      # only these
node test/run-e2e.mjs --changed      # those covering the files changed since the last commit (test/e2e-areas.mjs;
                                     # a change at the heart of the game, style.css included, runs them all)
npm run english                      # the English changed on purpose: write its golden files anew
npm run translated -- <name>         # a translation looked at again after its English changed (help/<id>: a chapter)
npm run balance                      # robot players play a round and it is summed up (Balance, below)
npm run balance:variant -- <name> key=value ...   # a copy of src with other numbers, for the robots to play
node scripts/help-shots.mjs [names]  # retake the Help's pictures (after a build; --lang=nl for the Dutch ones)
node test/visual/<name>.mjs          # screenshot scripts: PNGs in shots/ to look at
```

**Browser tests** need Chrome at `/usr/bin/google-chrome` (headless, SwiftShader WebGL). What they share is in
`test/browser.mjs`: starting a game, the phones (`PHONE`, `SMALL_PHONE`, `aPhone`), clicking, tapping and centring on
a map square, closing dialogs, the train dialog. They open the game with `?test` (`PAGE`), which alone gives them
`window.__game` and `window.__boot` (src/main.js; players get neither: test/e2e/no-tinkering.mjs). They start games
directly (past the title) on a small generated map (100×70) unless about a real map; two at a time, slowest first
(`test/.e2e-times.json`). Europe can take over 90 s to load beside another test. Don't rebuild `dist` while they run.

**Before publishing:** unit tests, the full browser suite, the Help pictures, `npm run build`, commit (with the
attribution lines), then `publish_files` of the changed dist files in patch mode; and `npm run pack`, zipped, for the
site (JP uploads it himself; the zip is never committed).
**Ignore** the publishing tool's warning that the page offers a file download: besides exporting a saved game, it is
PixiJS's own `extract.download` (screenshots), bundled but never called.

## Languages (src/lang)

The game and its Help are in English and Dutch. The player chooses at the top right of the title screen or the Game
menu (src/page-language.js); the address keeps the choice (`?lang=nl`; English: the plain address), never the browser's
language.

- **Another language** is a catalogue beside en.js, an entry in `LANGUAGES` (index.js: its name, and what sets it apart:
  the towns' own names, the space in an amount, whether words are written together) and a Help (`help/<tag>`). Its
  manifest for the Home Screen, its Help in `dist`, the links for search engines and the packed build's “Loading…” follow
  from that. Names of companies in Europe can be in it too (names.js, rivals.js).
- **Texts:** `say(name, facts)` gives plain text, `sayHTML` HTML with the facts escaped (but `{ html: '<a …' }`, for a
  link in a sentence); `refuse('noCash')` is the answer of a game function that cannot do something. A text is a string
  with {gaps}, or a function where grammar needs it (language.js), always a whole sentence. What nl.js lacks is said in
  English. The Dutch for the game's terms: docs/dutch-words.md.
- **Changing the language in a game** loads and draws nothing anew: `sayAgain` (ui.js) says the furniture, the ticker, the
  panel and the names on the map again; all else is said whenever it is shown. A new text that stays on screen belongs in
  `sayAgain`; test/e2e/language-choice.mjs compares the screen after a change with a page opened in that language.
- **Company names** follow the map, not the language spoken: English in Great Britain and the United States, Dutch in the
  Netherlands; only in Europe are they in the language spoken, when the company is founded. They are kept as text and
  never change.
- **Saves hold no language** (src/titles.js, save format 16): a town, station, industry or train keeps a `title`
  ({ station: 'York', form: 'east' }) and its `name` is a getter that says it (`called`: a name typed by the player); news
  is told by `tell(game, 'rateWar.stationKept', facts, …)`, kept as the text's name and its facts, its `headline` and
  `body` getters; dates are { month, year } (`sayDate`). Plain objects get these getters by their prototype (`named`,
  `newsItem`…; after loading, `nameAll`), so a clone or spread of one has no name. Saves of format 15 are converted on
  loading (old-saves.js; old news keeps its English words): test/old-saves.test.js, with real ones (test/saves).
  `english` speaks English whatever the language: stations and industries are numbered apart by their English names, so
  a game goes the same way in every language, and files of saves are named in it.
- **The Help is a book per language**, written out in full, with the same chapters, sections, links, pictures and tables
  (test/help.test.js), fetched only when that language is spoken. Its pictures are its own, but those without words
  (wagons, works, the icon) come from the English book. Bold names of buttons must be as in the catalogue. After changing
  an English chapter, change the Dutch one too. test/e2e/help-dutch.mjs opens every chapter on a computer and a phone.
- **The English is kept word for word** (test/english): `test/english.test.js` plays the simulation (four clumsy games, and
  scenes staged for what chance seldom brings: simulation.js) and compares one example of each kind of news, refusal and
  name with simulation.txt; the tours `english`, `english-business` and `english-maps` (test/e2e, sharing tour.js) read
  some 250 screens, dialogs, hints and short messages and compare them with english*.txt. English changed on purpose:
  `npm run english`, and read the difference before committing. Not covered: the Help's pages, a railroad's order to link
  two towns that fails, and a station ordered where there is no room (operate.js).
- **The translation:** test/lang.test.js checks that the catalogues match; test/lang/nl-from.json (and nl-help-from.json)
  note which English each Dutch text was made from, so after changing an English one, look at the Dutch and run
  `npm run translated`. The same tours run in Dutch (`dutch`, `dutch-business`: every text in its place, on a computer and a
  small phone: layout.js) and in a pretend language, `?test&lang=xx`, that puts every catalogue text between ⟦ ⟧ (`words`,
  `words-business`: no word on any screen outside the catalogues). With TOUR_SHOTS=<folder> they take a picture of every
  screen; shots/english*.nl.txt is all the Dutch there is to read.

## How JP wants to work

- **Red/green TDD:** the failing test first; verify with unit tests, browser tests and screenshots.
- **Ask first:** no unrequested features or behaviour changes (UI "snapping", cloud storage, detached ? and × and
  sticky footers in dialogs were all objected to). When a request is unclear, ask.
- **Previews** (pictures) before running the full pipeline for anything visual.
- **Faithful to the original**; where its manual is vague, say what was chosen.
- **Help:** plain language, no technical detail, each fact once, narrow tables (phones), alphabetical order, no "as
  in the original" on subject pages (only the differences chapter compares).
- **Step by step** when troubleshooting.

## Layout

- `src/game.js`: the entry point the UI and the tests import from: `createGame`, `advance` (each day the trains run;
  each month and year the economy, rivals, towns and books move on), re-exporting the others. The game's own modules
  import each other directly, never through game.js (so the real dependencies show).
  - `rules.js` (tables: stations, engines per era, scenarios, costs, limits, clock, the market's block and broker's
    fee), `company.js` (owners: `YOU` 0, rivals 1…, `NO_OWNER` 255; `rivalOf`, `stationsOf`, `openStations`, `spend`,
    `announce`; a company's name, cash and stock by owner, `companies`: yours live on the game, a rival's on itself),
    `stations.js`, `trains.js` (buying, refits, running stop to stop, cargo), `plans.js` (route plans: what is wrong
    with one, simplified, the wagons it needs, without a station, the cargo that suits it), `ways.js` (where trains
    go: paths, a new way from where a train is, putting it at a station), `construction.js` (laying and tearing up
    track), `growth.js`, `finance.js` (yearly costs, bonds, bankruptcy), `valuation.js` (book value, holdings, what a
    share is worth), `board.js` (the stockholders), `climate.js`, `economy.js`, `format.js`, `grid.js` (squares:
    distance, nearest, in bounds; a square's index in the world's arrays by `tileIndex`/`tileIndexOf`, and back by
    `tileXY` (`tileX`/`tileY` in the pathfinding's inner loop, no array per square); test/tidy.test.js keeps `y * w + x`
    from being written out again), `miles.js` (miles between places, by each map's scale).
  - `rivals.js` (a rival's life: chartered, building out, trading, failing, new rivals), `rival-network.js` (its
    network as modelled: towns served and sites, distances over its track, the unseen trains' traffic and earnings,
    links that pay), `ratewars.js`, `operate.js` (railroads you control), `stocks.js` (shares, tender offers,
    splits, the treasury limit, share history), `takeover.js` (taking over a rival you hold a majority of).
  - `save.js`: saves, in the browser's localStorage and as .sav files (Export, Import); `old-saves.js`.
  - Still one cycle, and meant: laying track can start a rate war (construction → ratewars), a war can leave a rival
    with nothing (ratewars → rivals: dissolved), and rivals build (rivals → construction).
- Maps: `src/maps/real.js` builds real maps from a description; `gb.js` (6 km squares), `us.js` (11 km), `eu.js`
  (Europe 1900, 12 km, 293×261: computers), `nl.js` (2 km); data from `scripts/extract-real.mjs` (Natural Earth;
  the Netherlands' coast from OpenStreetMap, credited in the Help). `world.js` makes the small test map;
  `track.js` pathfinding and track as bits (`linksAt`, `stepFrom`; `pruneTrack`: dead ends and cut-off track,
  `removeOwnersTrack`, `keepFastestWays`: after a lost rate war, the loser's networks joined to the station cut down
  to the fastest train paths between its stations there; ratewars.js `tearUpLines` uses it), `trackshape.js` shapes. `outlines.js` (title silhouettes) is generated.
- `src/render/`: PixiJS v8. `scene.js` (the stage, its layers, the frame loop) with `track-layer.js` (track in
  blocks), `places.js` (stations, names, badges, priority letters, what is in focus), `overlay.js` (the tool's:
  hover, catchment, surveyed route, railhead), `camera.js`, `input.js`, `train-sprites.js`, `effects.js`,
  `sharp-layer.js`; drawing helpers in `vehicles.js`, `buildings.js`, `paths.js`, `text.js`, `textures.js`,
  `locoart.js`, `carart.js`, `industryart.js` (every industry's square), `house.js`, `terrain.js` (the landscape);
  `units.js` has `S` (pixels a square).
  Destroy removed drawings with `{ children: true, context: true }`, or GPU memory leaks.
- `src/ui.js`: the frame round the map: it puts the parts together, and has the toolbar, the clock, the keys and the tick.
  `src/ui/`:
  - the screen: `furniture.js` (the buttons round the map, and their names), `in-focus.js` (what is in focus, following a
    train, a view in a dialog), `page-clicks.js` (places, railroads and trains by their names, a station's buttons),
    `panel.js` with a view each in `station-view.js`, `train-view.js` and `square-view.js`, `minimap.js`,
    `bottom-sheet.js`, `places.js` (links to stations, towns, railroads), `autosave.js`;
  - the tools on the map: `map-tools.js` (which tool a tap goes to; Survey and Remove Track; `reset` when a tool is taken
    up), `track-tool.js`, `station-tool.js`;
  - the news: `news.js` (as it comes: ticker, Stop press, what is held), `gazette.js` (the newspaper's pages);
  - dialogs: `modal.js` (every dialog's frame), `game-menu.js`, `trains.js` (the Trains pop-up; its filter
    `train-filter-bar.js`, matching by `src/train-filter.js`: fuzzy, the letters in order in a train's or a station's
    name), `finances.js` (the dialog, its tabs and keeping it up to date; its views in `company-books.js`,
    `stock-market.js`, `operate-railroad.js`, `takeover-confirm.js`, `bankruptcy-confirm.js`), `train-dialog.js` (with
    `route-plan.js`, `route-drag.js` and `pick-list.js`: the lists over it; `station-list.js`, the list of stations,
    shared with the Trains filter), `help.js`; `common.js` (with `masthead`, every dialog's newspaper head).
  `src/title.js`, `src/saves-ui.js` and `src/intro-art.js` (its drawing): the title screen (the map is generated only after Begin).
- Help search (`ui/help-search.js`, MiniSearch): each section (a chapter's opening, each <h2>) a document, the
  title boosted; every word must match (AND), the last as a prefix; fuzzy only when nothing matches as typed (so
  "shop" never finds "stop"); a multi-word query's phrase triples a section's score. Results replace the page
  (`#help.searching`); a result marks its words in the section opened (`mark.found`, gone after 4 s). Escape clears
  the search before it closes the help. test/help-search.test.js, test/e2e/help-search.mjs.
- Standalone build (the self-hosted zip, not the artifact): `npm run pack` runs the build, then
  `scripts/pack-standalone.mjs` writes `dist-standalone/` — `index.html` becomes a small loader (the inline CSS and the
  skeleton stay, so the loading splash paints at once; text "Loading…"), and the minified game bundle is XOR-scrambled
  into `assets/locomotive-plate.webp` behind a RIFF/WEBP header (posing as an image). The loader fetches it, unscrambles
  it and injects the game as a module. OBFUSCATION, NOT SECURITY (the key ships in the loader). The artifact still
  publishes the plain `dist/index.html`. help/content.js is left readable. test/pack-standalone.test.js and
  test/e2e/standalone.mjs (served over http, since fetch is blocked on file://).
- The clock bar over dialogs: with a dialog open (not the title screen) `.clock` is lifted above `#modal` (z 35)
  and the dialog opens below it (`--clock-bottom`, kept by ui.js with a ResizeObserver and on resize); fast, zoom, Game
  and ? rest meanwhile. It stays in reach over a dialog's pick lists too (inside #modal's layer); the help and the Stop
  press cover it (both pause the game). test/e2e/pause-over-dialog.mjs.
- A new game reuses the page: `createUI` clears what a game leaves on it (ticker, message, panel scroll and classes;
  the button icons go in once) and everything that listens is tied to the UI's abort signal (observers included).
- Phone panel: folded, it measures where the screen's visible bottom is (`visualViewport`, `100svh`,
  `-webkit-fill-available`; the highest wins) and grows by what is hidden below it.
- Icons: drawn in `icons/engine.svg` (64 grid); `node scripts/icons.mjs` makes the favicon (SVG, ICO 16/32/48), the
  Apple touch icon (180) and the web app icons (192, 512, maskable 512) into `icons/`, next to `site.webmanifest`; the
  build copies them beside index.html. The claude.ai artifact shows its own icon, not these. `scripts/icons.mjs` also makes
  `help/img/app-icon.webp` (the Help chapter on installing).
- No page zoom on phones: `touch-action: pan-x pan-y` on html/body (pinch and double-tap zoom off where honoured; the
  viewport tag says so too) and, for Safari on iPhone/iPad, its `gesture*` events cancelled (main.js). The map's own
  pinch uses touch events and is untouched.
- A train's shape (`src/trains.js`): `route`, a list of stops each `{ station }`, read through `routeOf`/`stopStation` (plans.js);
  `wagons`, each `{ type, load }` (`carTypes`); where it is in its route only through `standsAt`, `stopNow`,
  `stopNext`. The golden test's fingerprint maps trains back to the older shape (`asBefore`), so it shows these
  changes left the game itself as it was.
- Licences: the build reads which packages went into the bundle (esbuild metafile, `scripts/licences.mjs`) and puts
  each one's licence file, word for word, in the Help credits where `<!-- licences -->` stands. A new package gets its
  notice there by itself; `test/licences.test.js` checks. Bundle options are shared in `scripts/bundle-options.mjs`.
  The game's own licence: MIT, © 2026 Jurjan-Paul Medema (`LICENSE`, copied beside the page; first under Licences).
- PixiJS's text-measurement cache (the tiny-lru package) is replaced by our own `src/lru.js` through an esbuild alias
  in build.mjs (only lru(max), has, get, set are used); the bundle carries no third-party licence comment.
- Wagons per stop, as in the original: a route stop is `{ station, wagons }` (wagons: the types the train leaves it
  with; every stop names them, a new stop starting as a copy of the one before: `planOf`). On arrival, after delivering, a stop's wagons go on
  (`changeCars`: loads in cars of a kind kept stay, the rest go back on the platform). A train owns
  `ownedCars` = `carsNeeded(route)`: of each kind the most any one set has, added up (`wagonsNeeded`: by kind;
  two mail at one stop and two coal at another is four), or more while it still runs with more; a buy or refit pays only for an increase
  (book value and upkeep count owned cars). A station lost in a rate war: `routeWithout` gives its wagons to the next
  stop. The control: `src/ui/route-plan.js`, drawn as a route line (no boxes): a gold line down the left through
  each stop's numbered dot (drag the dot, or the ≡ handle at the end of its line, to move the stop; the line is drawn in pieces between dots, so no dot needs a
  background over the dialog's gradient); the station's name as large text (a long one wraps, its ▾ kept with the last word), × and the handle at the right end of its first line; the speed is the train's: tap (or point at) the engine in the drawing for its name and the speed; the train
  under it, its engine at the right (all stops' engines in one column: a shorter train starts after `room`), and under
  the engine Add wagon ▾ (a small ghost button, `addWagon`; none when full; the trains keep their scale). A wagon tapped (`dialog.tapped`) shows its name with a × to take it off; a tap
  elsewhere hides it. At the end of the line Add stop ▾ (a ghost button as large as the station names,
  by an open dot), then "back to" the first stop (its arrow an SVG: ↩ is an emoji
  on an iPhone). Undo for a removed stop. The engine (`train-dialog.js`) is one line the same way: its name opens
  a list of engines (`dialog.pick.kind === 'engine'`, a `.pick-pop` like the others, hanging under the engine's line on a phone too: `data-under`); in a refit "Keep the old engine"
  first. The dialog is one column (680px wide). Its lists float over the dialog (fixed; on a phone a panel from
  the bottom; wider, `placeList` in `pick-list.js` puts them beside their button), so they never change the dialog's length: an in-place
  list made it scroll when it closed. On a phone the panel ends at the bottom of what the screen shows (the
  visual viewport, or the Home Screen cut), and while a list is open the dialog can't scroll (`#modal:has(.pick-pop)`):
  Safari passes a swipe on the panel on to the dialog behind it.
  While its search field has focus (typing), a phone's list is a card at the top of the screen instead, growing
  down: the matches left sit near the top, clear of the keyboard, whatever the browser reports of it (an app's web
  view may report no keyboard at all, or not its bar of suggestions: then the list takes the upper half).
  An open list is shaded at its top/foot while choices are out of sight that way (`shades`); no buttons or counts
  (the borders and shading say enough). Lists look like lists, not dialogs: 4px corners, light shadow.
  No grab handle: the panel can't be dragged. On a phone the list is a card 12px above the
  visible bottom, its own bottom edge in sight (`GAP` in `place`).
  Stops: removed by the × on a stop's line, "— no station —" in its list, or dragging one out over any
  side of the list (`OUT` px). Wagons (`dragWagon`): along the train to move, onto another stop's train to move there
  (a full train takes none), beyond the list's edge to take off; by mouse or touch at once (`touch-action: none` on
  wagons: a drag on a wagon is never a scroll). Hovering shows a wagon's name (`hover`/`showName`: one `nameTag` maker for all the name labels). Every stop's train
  at the scale of the longest (a shorter one followed by room). Each redraw keeps the dialog's scroll and the changed stop's place on screen.
  A priority shipment is delivered (or left at the stop) before the train changes wagons there, then picked up with
  the wagons it leaves with (`priorityAt` before and after `changeCars` in `arrive`), and again as it leaves a stop
  (`stepTrain`, after `loadCars`): a new train built where a shipment waits never arrives there first, and a shipment
  may be offered (or a car fitted) while a train stands at its source.
- Refit of a train in service (`refitTrain`, `reroute`, `changeCars` in `src/trains.js`), as in the original: a new
  engine at once; new cars at the stop that names them (at once if the train stands there); a new route takes over from where the train is (`train.at`: a
  station the new route left out, which it leaves from). `changeRoute` is the only way a route changes (refits, rate
  wars); track torn up under a train: see Never reversing, below.
- The title (`src/game-title.js`, style.css `.game-title`): Magnate / bold italic "of" between rules / "the Iron
  Road", the engine on the right-hand rule. Its alignments (the cowcatcher at the d of Road, the wheels on the lower
  line, the gaps) are checked on screenshot pixels in `test/e2e/game-name.mjs`: text boxes and canvas text measures
  were off by a letter's side margin. The engine sits on an unseen copy of "the Iron Road" (`.t-track`), so it lines up
  at every size.
- iPhone Home Screen (claude.ai saved to it): the page draws below the status bar but tells the game's frame it starts
  at the screen's top, so the frame's bottom is the status bar's height below the screen, and nothing in the frame can
  measure it (safe-area insets are 0 there, touch screenY agrees with the wrong position). Detected by being framed
  with `navigator.standalone`; the height comes from a table per screen size in `src/ui/home-screen.js` (the top
  safe area, the larger where models share a size; unknown tall phones get the largest). Add new iPhone sizes there.
  Found with a temporary on-screen box of measurements and a ruler (commits marked TEMPORARY, since removed).
- `src/gpu-memory.js`: counts the graphics card's buffers and textures and live canvases (the redraw test watches it).

## Rules and design decisions

- **Look:** as good-looking as possible and respectful of the original, not EGA-retro.
- **Saves:** only the browser's localStorage and files the player keeps (.sav), never cloud or account storage. Inside the Claude app on an iPhone a
  saved game's data can come back empty (the app's storage, not ours): such saves are not listed (`listSaves`).
- **Track and trains:** no signals, no collisions; diagonals allowed, no sharp corners. Suggested routes
  (`findBuildPath`) weigh length, bends and crossings, run nearly straight, and reuse your own track with smooth
  forks. Trains reverse at any station on their way. Routes: 2–9 stops (`MAX_STOPS`; the original four), a station
  may come again but not twice in a row nor last when first (`routeProblem`); a plan with such repeats (the dialog
  allows them while a route is built) is saved simplified (`simplifyPlan`: each run of one station one stop, with
  the wagons of its last in calling order; the end matching the start: the start's). Touch steering: taps add waypoints
  (`routeVia`), tapping the route cuts it back (`uiState.fixed`), tapping the end builds.
- **Stations:** start as depots and are upgraded; never turn once built (except a first one on bare ground, once).
  Engine shops: the first station's free; a new train is built at the shop nearest along the track to its first stop.
  `stationProblem` is the one rule for where a station may go (`canPlaceStation` for rivals).
- **Running costs** (`game.js`, `climate.js`, `economy.js`): cars 5,000; maintenance = engine + 500 a car + wear
  (a quarter after a shop visit); station upkeep by size plus hotels and restaurants; 12% on negative cash at the
  year end; freight rates fall over the decades (the original's divisor); `RATE_SCALE` so a good train pays for
  itself in one to three years (`test/balance.test.js`). What a load pays and what there is to carry: Balance, below.
- **Priority shipments** (`priority.js`, `game.priority = { cargo, from, to, fee, stocked, since }`, `train.priority`):
  as the original's manual: any train of yours with the car picks it up where it waits (every one), stocks each
  station it calls at, the first to the destination is paid the fee as other income (`ledger.other`, in the annual
  report and Finances). Undocumented, chosen: 2,000 a square (20k–100k: by the square, so the same on every map, and about as much as two
  dozen ordinary loads), −5% a month, cancelled at 10,000, offered with
  odds 1/12 a month when none waits (between two of your stations, the destination among the farther half). Its own
  luck (`game.priorityLuck`, a snapshot of the business luck, and the month), so rivals and markets play out as before.
  (JP: accepted for now, but a leaking abstraction: the game needs no such determinism; it only spares rebuilding
  the test fixtures. When those are rebuilt anyway, go back to one sequence.)
  Map: P/D badges on the station plaques (`markPriority` in render/places.js).
- **Economic climate:** five states along the original's paths (a boom ends in a panic), at least six months each;
  it moves cargo supply, track costs, bond rates and share prices; each change is news.
- **Bonds:** the game starts with one at 4% (the rules' rate for a first bond in normal times). A new bond costs the
  climate's rate (2% boom to 6% panic) + 1% a bond outstanding + 1% a bankruptcy; none once that reaches 9%
  (`BOND_RATE_LIMIT`: 7 bonds in a boom, 5 normal, 3 in a panic).
- **Bankruptcy** (`bankruptcyPlan`, `declareBankruptcy`; the confirmation shows the plan): cash repays bonds, dearest
  first, while it can; half the rest are cancelled (rounded down); treasury stock and rivals' holdings cancelled,
  100,000 public shares; no track for you (`trackBanned`) until cash > 0 and no bonds.
- **Stockholders** (`board.js`, `game.board = { mood, prices }`): judged each year end from the third, after the
  report. Price up and the 5-year average return positive: a step calmer; up but still a loss over five years: no
  change; down by a tenth or more: a step angrier (Pleased, Uneasy, Unhappy, Angry); a slip of less than a tenth
  (`BAD_YEAR`) counts as a year up: the climate alone moves prices that much, and it threw out robots (and people) with
  millions in the bank. Angry: a warning in the news; another year down and
  you are thrown out (`game.over`), unless your treasury holds half your stock. The original judged every two years and
  doesn't document the rule; this is a reading of its manual. A passive player is out after 6–9 years.
- **Errors** (`ui/errors.js`): each frame's parts run guarded (`errors.guard('game step' | 'drawing' | 'screen', …)`),
  and the page's own error events are caught too: an error never stops the frame loop (it once froze the game for
  good). The first of a kind pauses the game and becomes a news item (kind `error`, `details`: message, stack, where,
  count, build, browser, and the game around it: trains, rate wars…); its ticker line and back-issues line open a
  pop-up whose button copies the details as JSON. Each is also told to the console as `[game error]`, which the
  tests' `collectErrors` counts as an error. `__BUILD__` (build.mjs) is the commit built from.
- **Stock splits** (stocks.js `splitStocks`, at the year end after the stockholders judge): a price that reached
  `SPLIT_AT` (100, any currency) in the year (`stock.peak`) splits two for one: shares, holders, price, `prev`, the
  chart history (`hist`, by `HALF`) and the board's year-end prices are all adjusted, so nothing jumps. Tests that
  give someone a majority use a share of `stock.shares`, never a fixed count: shares split.
- **Treasury limit:** at least 10% of a railroad's shares stays outside its treasury (`TREASURY_MAX`, `treasuryRoom`):
  buying its own stock and tendering for holders of it are refused beyond that; the Stock market tab greys the
  buttons out and says why. Your stock that a rival you take over held fills your treasury up to the limit; the
  rest goes back to the public.
- **A town buying shares** (`town-offers.js`; the dialog `ui/town-offer.js`, from station-tool.js after you build a station):
  your first station serving a town gives the biggest such town its one chance (`game.townsAsked`), from the second
  annual report on (`OFFERS_FROM`): `OFFER_CHANCE` by
  size, and only if 10,000 × the price fits its `TOWN_BUDGET`. Accepting adds 10,000 shares to the public and the money
  to your cash. Tests decide the chance with `window.__townOfferRoll`.
- **Being taken over** (stocks.js `warnOfRaiders`, `threatened`): a rival holding a quarter of your shares is news,
  again at 40% ('threat' gazettes; `game.stock.warned` remembers, reset when it sells below a quarter); meanwhile a red dot
  on the Finances button. Game over (taken over or thrown out, `game.over = { reason, short }`): the extra edition says
  "Game over" plainly; after it a banner (`#over-banner`) on the map with New game / Load, its text reopening the
  edition; every tool but Survey refused.
- **Stock market:** no personal money (railroads trade stock with their own cash); 10% broker fee; tender offers at
  twice the price once the public holds none; no compulsory bid at 50%; treasury stock is no asset. Book value: cash −
  bonds + stations, trains and track at cost (`world.trackValue`) + other railroads' stock at what it would fetch;
  write-offs follow by themselves. Share prices head for book value + 4 years' profit, × the climate.
- **Rivals:** trains invisible, earnings modelled. At most three in business: the first after 6 months, 2 and 4
  years; when one is gone (dissolved or taken over, `game.rivalGone`) a new one may come after a year, odds 1/6 a month.
  Six names a map, then "New …"; the first free of three colours. Their names link to their main station
  (`mainStation`: the one that earned most).
  - **Rate wars:** start by laying track into a competitor's station; a year later the better-served side wins; the
    loser's line is torn up back to the next station or junction (`pruneTrack` in track.js takes stubs too) and it waits 18 months
    for that station. Early ends are always announced with the reason (`endWar`).
  - **Failing:** months below 5 a share are counted after a rival's first two years (`GRACE_DAYS`); after 24
    (`LOW_MONTHS`), at a year end, even odds it is dissolved (not one you control): its stations become `gone` (they
    keep their place in `game.stations`, since a station's id is its place; code going through all stations uses
    `openStations`, which `test/tidy.test.js` checks), its track and other rivals' stubs into it go (yours stays), its
    rate wars are forfeit (`forfeitWars`: the other side wins at once, taking its station, which stays on the map, or
    keeping its own), its holdings go back to the public.
  - **Control:** with a majority you operate it at arm's length (it builds only on your orders, never fights you) or
    take it over (its cash, bonds, stations and track become yours).
- **Maps and eras:** eastern United States 1830, Great Britain 1828 (with Locomotion No. 1), Europe 1900, the
  Netherlands 1839; town sizes and open sites vary a little each game (`worldSpec = { map, vary }`; the land never
  changes; without `vary` always the same). Europe runs its calendar slower (`speeds`: a day a second at Play, the others two; 7/3 at Fast, the others seven) and its trains at half pace.
- **Each map its own economy** (`ECONOMIES` in economy.js: cars, industries, what towns buy; `small` for the test
  map): producers, mills (`takes` → `makes`, local input first, deliveries converted, growth credit split over the
  area's mills of a kind), suppliers placed beside mills (`besideMills`), fertiliser grows farms, US oil from 1859
  (`def.opens`). Pictures: `node scripts/cargo-pictures.mjs`; Help tables: `node scripts/cargo-tables.mjs`.
- **Dialogs and the clock:** the game goes on while a dialog is open, except the Game menu; news waits until it is
  closed. Dialogs stay up to date (`sheet.live`, `patchSheet` redraws only what changed). Dialogs scroll as a whole
  page with everything in them; only the Help's bar and contents stay put.
- **The panel:** a dark deck (Trains/Finances/News, minimap, tools) over a folder whose tab (`#focus`) names what is
  in focus; the cash beside the tab in a column of fixed width (up to hundreds of millions, 14px clear), so the tab
  keeps its width; "Cash" labelled like the tab's own label. On a computer the panel is 410px (`--side`: room for
  "New Station" beside the most cash), narrower only where the map would get under 560px; the text stays as it was
  (JP: bigger would cramp it again). The top bar sits centred over the map, beside the logo from 1360px down to
  1230px, under it below that, tighter below 900px (`test/e2e/hud-fit.mjs`). On a phone the panel is a bottom sheet
  folding down to the tab.
- **Views in dialogs** (`openFocus` in in-focus.js, `focusHTML` in panel.js): what is in focus (not a tool) can also be
  worked in a dialog, the panel's view kept up to date: from the focus tab (then holding an outlined button; the whole
  tab answers), a double click or tap with Survey (500 ms), or a station of yours clicked with the Station tool. A
  followed train's engine is kept in the middle of the part of the map in sight (below the top bar; on a phone, above
  the panel: `centreInSight`).
- **Buttons:** gold fill finishes a task; brass (`.btn.brass`) for ordinary actions; an outline for leaving; red for
  what can't be undone (Retire this train, Declare bankruptcy). What is chosen: a gold outline with a light wash.
  Nothing that can't be pressed is outlined.
- **Help** (`src/ui/help.js`): a book over everything, opened by a ? on the title, the toolbar and each dialog (its
  own chapter); the game waits meanwhile. Chapters in `help/chapters/NN-id.html`, pictures in `help/img/`; the build
  writes `dist/help/content.js` and copies the pictures; `test/help.test.js` checks links, pictures and topics. On a
  phone the contents open as the page itself (in the Claude app on an iPhone a fixed-position list was hidden).
- **Title screen:** the title in two widths with "of the" between rules, the American 4-4-0 running on the spot
  (animated for everyone, reduced motion included: JP's choice); the maps stacked, each with a soft silhouette of
  its land (`node scripts/map-outlines.mjs` when a map changes).
- **Engines** on the map are drawn from their own looks (`LOCO_LOOKS`, as in the dialogs). Buy and Refit draw the
  train as it will run; wagon kinds that suit the route are marked (`routeCargo`).
- **The automatic save:** every 3 minutes of play and when the page goes out of sight, one slot (`auto`), listed
  first as "Continue where you left off"; removed when the game is over.
- **News over dialogs** (`news.js` process): `tell(game, text, facts, kind, extra)`; `extra.urgent` (a rate war you are in,
  a takeover threat, a priority shipment) with `extra.show` ({ station } | { stocks: true }); `extra.front` puts
  news of an otherwise brief kind on the front page (a town grown into a city, a delivered shipment); an annual
  report's news has `extra.year`. Lists of news (back issues, While you were busy) use one `newsLine`. With a dialog open,
  urgent news is the Stop press slip (`#stop-press`, fixed, over the dialog; the game waits: `uiState.pressPause`; Show me
  closes the dialog quietly and goes there, dropping held news, which stays in the archive; Later resumes). Other
  news is held (`uiState.held`) until the dialog closes: then one page (`recap`), or the one item as before (an annual
  report after the rest). Urgent news with no dialog: its gazette page, pausing, with Show me. A new engine
  (`advertiseEngines` in game.js, at the start of its year) is advertised (`advert`, kind `engine`, `loco`); in the back issues and the While you were busy page
  (`recap`) its line unfolds into the same advertisement (`adLine`, a `<details>` with `adHtml`).
  No count of held news on the dialog (nowhere good for it; the recap covers it).

- **Never reversing on open track** (ways.js): a train reverses only at a station (one it calls at or passes
  through). `findTrainPath(world, { x, y, dir }, …)`: from a train on its way, the square ahead, arriving there `dir`
  (track.js `search` starts in that state, so it may only turn where turning is allowed: at a station). `wayFrom`:
  the way from where a train is (the path starts at the square behind it; `goOn` keeps `segPos`, so it does not
  jump; train-sprites cuts the trail there, `cutTrail`). Used for a refit's `next` (`headFor`; standing: `goTo`, read
  by `stopNext`/`departFrom`) and for a route changed under a train (`headOn`: the stop it can reach soonest).
  Track torn up under a train (`trackLost`, from ratewars' tearUpLines with the stations nearest by rail as the track
  lay before, `nearestByRail`), or no way on at all: `relocate` puts it at that station, `vanished` (not drawn; the
  trail dropped) until it sets off from there (`setPath` clears it); a route of fewer than two stops: it stays so.
  The refit dialog: "Heading for X ▾" under the route (`dialog.next`: the stop object, followed as stops move; applied
  only if chosen; kept up to date with the train by `sheet.live` until you choose, not while a list is open or a
  drag is on). On the line: a cream ring round that stop's dot (`.marked`) and `TRIANGLE` midway on the line into it
  (drawn in the row of the stop before; for the first stop halfway down the arrow back, made `STEM` longer). The
  triangle's flat point is the line's 3px, placed from the line's own left, so they meet pixel for pixel (a 14px
  triangle centred on its own did not: they snapped to pixels differently).

## Balance (what a load pays, what there is to carry, how fast the clock runs)

Set in December 2026 by measuring, not by feel: robot players of several skills (`scripts/balance/robots.mjs`: passive,
clumsy, novice, beginner, average, expert; each a policy of when and where to build, how many trains, bonds, upgrades)
played some 800 honest games on all four maps through the game's own modules, first with the numbers as they were and
then with about twenty other sets (copies of `src` with other numbers: `scripts/balance/variant.mjs`).

- **What was wrong:** good lines returned 60–130% a year, so money was never what a player was short of: the average
  robot netted over a million in its first Dutch year and had the whole map in five; one purchase every 2–9 seconds at
  Play. A plain cut in fares does not mend it: the average robot stays rich while beginners are thrown out (their
  short lines between small towns earned a fifth of a good line's return). A priority shipment paid as much as 35–170
  ordinary loads, and by the kilometre, so the Dutch map always paid the least and America and Europe often the most.
- **The rules now** (`economy.js`, `rules.js`, `priority.js`, `rival-network.js`, `board.js`):
  - fares: `RATE_SCALE` 0.175 (was 0.3), and they **taper** (`fareDistance`): the first ten squares pay 60% more a
    square than the rest. This lifts the short lines a beginner builds; a hop inside one city still pays in proportion
    to its length (a plain fixed part made such shuttles the best line of all: tried, and dropped);
  - supply: each town 0.4 loads of passengers and 0.22 of mail a month whatever its extent (`TOWN_SUPPLY`), plus 0.15
    and 0.08 a square (`CITY_SUPPLY`, was 0.55 and 0.3): a village as before, a town 2.4 times less, a city 3 times.
    One or two trains carry what a line has, so more and faster trains no longer multiply the income;
  - `scenario.fares`: 0.7 on the Dutch and European maps, whose first engines carry far more in a year;
  - `RIVAL_CARRY` 0.7 (was 0.25, of a supply that was 2–3 times as big): what `test/balance.test.js` asks, a rival
    earning about what you would on its network. More (1.0 was tried) takes 5–9 stations from a beginner in rate wars;
  - stockholders: only a fall of a tenth or more is a bad year;
  - priority shipments: 2,000 a square, 20,000–100,000, cancelled at 10,000. (First 1,000 a square: JP found them not
    worth the trouble, and the robots left nearly all to expire, 2–6k a year. At 2,000 the average robot takes 10–14 of
    15 in twenty years, 40–55k a year for 18–29k of trains bought for them; at 3,000 the Dutch beginner robot got a
    third of its profit from them.)
  - the clock: two days a second at Play (was three; a year in three minutes), seven at Fast; Europe as it was. Slowing
    the *trains* instead (to 60%) cost 35–60% of the income and sank beginners: the clock changes nothing in the economy.
- **What it gives** (median net profit, year 5 / 10 / 20, 4 games each; before: beginner 0.7–1.9M in year 5, average
  1.5–11M, expert 2.7–24M): beginner 80–210k / 180–420k / 250–670k; average 310–820k / 0.9–2.1M / 1.5–4.0M; expert
  0.4–1.8M / 2.5–2.8M / 2–12M. The average robot has 5M in cash around year 15–17 (was 5–10). A purchase every 15–20
  seconds at first for a beginner, later about one a minute.
- **Still open:** rivals are weak beside a player who builds (12–41% of your value in year 10), yet fold and are
  replaced more often than before; a player who never replaces an engine is thrown out between years 11 and 29 (wear);
  the Dutch and European maps are still the richest for skilled play in the first five years; on the American and
  British maps the first better engine (1838, 1834) doubles or trebles profits within two years.
- **Weighing a change:** `npm run balance:variant -- dearer rate=0.15`, then
  `npm run balance -- --out=dearer --src=balance-out/variants/dearer/src`, and compare with `npm run balance` (the
  game as it is). Results in `balance-out/` (not in git). About three minutes a round for two maps. Robots cannot judge
  feel: play it too. `test/balance-robots.test.js` keeps the robots able to play as the game changes.

## Drawing and memory (phones)

- Town names (`nameTowns` in places.js, `label-room.js`): where two would run through each other, far out only the first
  is shown (the one in focus, the larger town, the first in the map's list); at close range all are, if need be a line
  higher. Worked out again only when the zoom, a town's size, the focus or the language changes.
- Landscape resolution (`bakeScale`, `chunks.js`): phones get a 150 MB budget (mipmaps counted); bigger maps drawn at
  0.75–0.25 and sharpened where zoomed in (`sharpen.js`, at most 12 sharp pieces). Landscape pieces are uploaded and
  their canvases freed; after a lost GPU context they are painted again. No MSAA on phones.
- Without a graphics card (robots' browsers) PixiJS falls back to the 2D canvas by itself; `landscape.js` then keeps the
  canvases, as each frame is drawn from them. Never empty a canvas that is still a texture's source there.
  test/e2e/no-gpu.mjs plays without WebGL and compares the map with one drawn with it.
- Track in 16×16 blocks (`TRACK_BLOCK`), each redrawn only when it changes; stations only when type, angle,
  improvements or colour change (`scene.redraws()` for tests). Towns from an atlas of square pictures; a town grows
  to at most 20 squares (`CITY_MAX_TILES`).
- Small islands are drawn from smoothed outlines (`world.islets`); no train across the sea (`separateCoasts`, straits
  per map, Anglesey joined on the Europe map).

## Saves and compatibility

- A save holds the game state with the map's towns and industries (`VARIED`) and only what differs from the fresh
  land, regenerated from the map's seed. `SAVE_FORMAT` 16; older than `MIN_SAVE_FORMAT` (15) are refused (JP chose, 29 November
  and again 12 December 2026, to drop older-save layers); one migration, from 15 (names to titles).
- Every save is sealed (`sealOf`: a keyed 128-bit hash of its bytes, in front of them, container `IH2:`, .sav files
  `MIR2`); a save changed afterwards is refused as altered. Only against editing by hand: the key is in the code.
  Unsealed saves (`IH1:`, `MIR1`) are refused as too old, and offer no Export. A change to the land itself or to the shape of saved state needs a
  new format with a migration (`MIGRATIONS`); new fields with defaults (`?? 0`) need none. Sizes: a new game ~12 KB,
  ten to fifteen years ~20–26 KB.
- `test/golden.test.js`: a fixed ten-year game on two maps must end exactly the same; after an intended rule change,
  check the change and put in the new fingerprints. `test/vary.test.js` pins Great Britain's land.

## Open ideas (not agreed; ask before doing)

- Union stations when building into a controlled railroad's station.
- Count badges on the Trains/News buttons.
- One ban covering all rate wars, rather than one per station.
- A different map sprite for each engine.
