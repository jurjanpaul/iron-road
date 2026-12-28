// Which browser tests (test/e2e) cover which source files, for `npm run e2e:changed`: it runs the tests for
// the files changed since the last commit (and any test file changed itself). A file marked ALL, or one
// listed nowhere, runs them all. Keep every source file listed (test/e2e-areas.test.js checks).
export const ALL = '*';
export const AREAS = {
  // the heart of the game and the page: everything
  'src/game.js': ALL, 'src/ui.js': ALL, 'src/ui/modal.js': ALL, 'src/ui/errors.js': ['errors'], 'src/ui/autosave.js': ['autosave', 'save'], 'src/ui/places.js': ALL, 'src/ui/panel.js': ALL, 'src/ui/station-view.js': ALL, 'src/ui/train-view.js': ALL, 'src/ui/square-view.js': ALL, 'src/ui/map-tools.js': ALL, 'src/ui/track-tool.js': ALL, 'src/ui/station-tool.js': ALL,
  'src/ui/furniture.js': ALL, 'src/ui/in-focus.js': ALL, 'src/ui/page-clicks.js': ALL, 'src/ui/trains.js': ALL, 'src/ui/game-menu.js': ALL, 'src/main.js': ALL, 'src/template.html': ALL, 'src/world.js': ALL,
  'src/render/scene.js': ALL, 'src/render/track-layer.js': ALL, 'src/render/places.js': ALL, 'src/render/label-room.js': ['town-names', 'label-order'], 'src/render/overlay.js': ALL, 'src/lru.js': ALL, 'src/render/units.js': ALL, 'src/render/towns.js': ALL, 'src/render/house.js': ALL, 'src/render/landscape.js': ALL, 'src/render/text.js': ALL, 'src/render/textures.js': ALL, 'src/render/paths.js': ALL, 'src/render/vehicles.js': ALL, 'src/render/buildings.js': ALL, 'src/render/camera.js': ALL, 'src/render/input.js': ALL, 'src/render/effects.js': ALL, 'src/render/train-sprites.js': ALL, 'src/render/sharp-layer.js': ALL, 'src/save.js': ALL, 'src/style.css': ALL, 'src/format.js': ALL, 'src/grid.js': ALL, 'src/rules.js': ALL, 'src/company.js': ALL, 'src/stations.js': ALL, 'src/trains.js': ALL, 'src/plans.js': ALL, 'src/ways.js': ALL, 'src/growth.js': ALL, 'src/construction.js': ALL, 'src/finance.js': ALL, 'src/town-offers.js': ['town-offer'], 'src/ui/town-offer.js': ['town-offer'], 'src/valuation.js': ALL,
  // the title screen
  'src/ui/icons.js': ['dialogs'], 'src/title.js': ['languages', 'language-choice', 'title', 'title-phone', 'game-name', 'gb', 'netherlands'],  'src/game-title.js': ['game-name', 'title', 'title-phone'], 'src/template.html': ['game-name'], 'src/names.js': ['title'], 'src/intro-art.js': ['title', 'title-phone'],
  'src/maps/outlines.js': ['title', 'title-phone'], 'scripts/map-outlines.mjs': ['title'],
  'src/gpu-memory.js': ['redraw'],
  'src/saves-ui.js': ['languages', 'autosave', 'save', 'title', 'title-phone', 'feedback', 'save-file'],
  // the languages
  'src/lang/language.js': ALL, 'src/lang/index.js': ALL, 'src/page-language.js': ['language-choice', 'languages', 'title-phone', 'game-over'], 'src/lang/en.js': ALL, 'src/lang/nl.js': ['languages', 'dutch', 'dutch-business'], 'src/escape.js': ALL, 'src/titles.js': ALL, 'src/old-saves.js': ['languages', 'save', 'autosave', 'save-file'], 'src/lang/places-nl.js': ['languages'],
  // dialogs and panels
  'src/ui/help.js': ['help', 'help-dutch', 'help-search'], 'src/ui/help-search.js': ['help-dutch', 'help-search'], 'scripts/help-bundle.mjs': ['help', 'help-dutch'],
  'src/ui/common.js': ['dialogs', 'title-phone', 'news', 'books', 'feedback'],
  'src/ui/finances.js': ['books', 'cash', 'dialogs', 'company-dots', 'rivals', 'feedback', 'panel-layout'],
  'src/ui/company-books.js': ['books', 'cash', 'dialogs', 'feedback', 'bankruptcy'], 'src/ui/bankruptcy-confirm.js': ['bankruptcy'],
  'src/ui/stock-market.js': ['books', 'cash', 'dialogs', 'company-dots', 'rivals', 'feedback'], 'src/ui/operate-railroad.js': ['rivals'], 'src/ui/takeover-confirm.js': ['rivals'],
  'src/ui/news.js': ['stop-press', 'news', 'places', 'dialogs', 'europe'], 'src/ui/gazette.js': ['stop-press', 'news', 'places', 'dialogs', 'europe', 'errors'],
  'src/ui/train-dialog.js': ['heading', 'engine-line', 'gb', 'europe', 'costs', 'cash', 'dialogs', 'trail', 'main', 'feedback', 'route', 'chains', 'refit-running', 'train-edit'],
  'src/ui/route-drag.js': ['route-plan', 'route-plan-drag', 'route-line'], 'src/ui/route-plan.js': ['heading', 'route-line', 'engine-line', 'route-plan', 'route-plan-drag', 'route-plan-phone', 'route-plan-panel', 'route', 'costs', 'chains', 'train-edit', 'refit-running', 'refit-in-red', 'engine-alone', 'dialogs'],
  'src/ui/pick-list.js': ['route-line', 'engine-line', 'route-plan', 'route-plan-phone', 'route-plan-panel', 'route', 'dialogs', 'trains-filter'],
  'src/ui/station-list.js': ['route-plan', 'route-plan-phone', 'route', 'chains', 'trains-filter'], 'src/train-filter.js': ['route-plan', 'trains-filter'], 'src/ui/train-filter-bar.js': ['trains-filter'],
  'src/ui/bottom-sheet.js': ['phone-panel', 'mobile', 'focus-scroll', 'title-phone', 'panel-layout', 'hidden-bottom', 'home-screen', 'new-game'],
  'src/ui/home-screen.js': ['home-screen', 'hidden-bottom', 'phone-panel'],
  'src/ui/minimap.js': ['main', 'phone-panel', 'scroll-edges'],
  'src/focus.js': ['focus-scroll', 'places'], 'src/pick.js': ['main', 'mobile'],
  // the business
  'src/economy.js': ['costs', 'main', 'books', 'chains'], 'src/render/industryart.js': ['chains', 'gb', 'main'], 'src/climate.js': ['costs'], 'src/stocks.js': ['rivals', 'books'], 'src/takeover.js': ['rivals', 'memory'],
  'src/rivals.js': ['rivals', 'main'], 'src/board.js': ['books', 'news', 'bankruptcy'],
  'src/priority.js': ['priority'], 'src/ratewars.js': ['rivals', 'main', 'war-cleanup'], 'src/operate.js': ['rivals', 'main'], 'src/rival-network.js': ['rivals', 'main'], 'src/miles.js': ['rivals', 'priority'], 'src/sharechart.js': ['rivals'], 'src/heap.js': ['main'], 'src/rng.js': ['main', 'save'],
  // track and trains
  'src/track.js': ['main', 'trail', 'rivals', 'places', 'waypoints', 'war-cleanup'], 'src/trackshape.js': ['main', 'trail'], 'src/dirs.js': ['main', 'trail'],
  // drawing
  'src/render/terrain.js': ['main', 'memory', 'phone-europe', 'scroll-edges'], 'src/render/chunks.js': ['memory', 'phone-europe', 'scroll-edges'],
  'src/render/sharpen.js': ['phone-europe'], 'src/render/geometry.js': ['main', 'trail'], 'src/render/locoart.js': ['costs', 'europe', 'gb', 'train-list'], 'src/render/carart.js': ['train-list', 'chains'],
  'src/render/gestures.js': ['mobile', 'phone-panel', 'scroll-edges'],
  // the maps
  'src/maps/real.js': ['gb', 'europe', 'phone-europe', 'netherlands', 'chains'], 'src/maps/gb.js': ['gb', 'chains'], 'src/maps/gb-land.json': ['gb'],
  'src/maps/us.js': ['phone-europe', 'chains'], 'src/maps/us-geo.json': ['phone-europe'], 'src/maps/us-bbox.js': ['phone-europe'],
  'src/maps/nl.js': ['netherlands', 'chains'], 'src/maps/nl-geo.json': ['netherlands'], 'src/maps/nl-bbox.js': ['netherlands'],
  'src/maps/eu.js': ['europe', 'phone-europe'], 'src/maps/eu-geo.json': ['europe', 'phone-europe'], 'src/maps/eu-bbox.js': ['europe', 'phone-europe'],
  // how the page is built and tested
  'build.mjs': ALL, 'package.json': ALL, 'package-lock.json': ALL, 'test/browser.mjs': ALL, 'test/run-e2e.mjs': ALL,
};

// The files with words the player reads, to which the tours of the English belong too (test/english/tour.js).
const TOURS = ['english', 'english-business', 'english-maps', 'words', 'words-business'], DUTCH = ['dutch', 'dutch-business'];
for (const file of ['board', 'climate', 'construction', 'economy', 'finance', 'focus', 'format', 'game-title', 'growth', 'operate', 'plans', 'priority', 'ratewars', 'rivals', 'rules', 'saves-ui', 'save', 'sharechart', 'stations', 'stocks', 'takeover', 'title', 'town-offers', 'trains',
  'maps/gb', 'maps/us', 'maps/eu', 'maps/nl', 'ui/common', 'ui/errors', 'ui/finances', 'ui/company-books', 'ui/bankruptcy-confirm', 'ui/stock-market', 'ui/operate-railroad', 'ui/takeover-confirm', 'ui/game-menu', 'ui/help', 'ui/map-tools', 'ui/news', 'ui/gazette', 'ui/pick-list', 'ui/route-drag', 'ui/route-plan', 'ui/station-list', 'ui/town-offer', 'ui/train-dialog', 'ui/train-filter-bar', 'ui/trains'].map(name => `src/${name}.js`))
  if (AREAS[file] !== ALL) AREAS[file] = [...AREAS[file], ...TOURS, ...DUTCH];

// The tests to run for these changed files, and why: { tests: [...] | ALL, why: { test: [files] } }.
export function testsFor(changed, allTests) {
  const why = {};
  const add = (test, file) => (why[test] ??= []).push(file);
  for (const file of changed) {
    const e2e = file.match(/^test\/e2e\/([\w-]+)\.mjs$/);
    if (e2e) { add(e2e[1], file); continue; }
    if (!file.startsWith('src/') && !(file in AREAS)) continue; // notes, unit tests, scripts: no browser test needed
    const area = AREAS[file] ?? ALL; // a source file listed nowhere: to be safe, everything
    if (area === ALL) return { tests: ALL, why: { [file]: 'runs everything' } };
    for (const test of area) add(test, file);
  }
  return { tests: allTests.filter(test => test in why), why };
}
