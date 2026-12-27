# [Magnate of the Iron Road](https://iron-road.jurjan-paul.nl)

*A browser tribute to Sid Meier's Railroad Tycoon (1990).*

**Play it at [iron-road.jurjan-paul.nl](https://iron-road.jurjan-paul.nl)** — this repository is the source that runs there. In English and [in Dutch](https://iron-road.jurjan-paul.nl/?lang=nl).

![The title screen of Magnate of the Iron Road](docs/images/title.png)

> **🤖 AI disclosure.** Effectively all of this project — code, tests, help text and artwork — was written by **Anthropic's Claude Code (Opus 5.5)** in a single weeks-long session, as directed (prompted) and playtested by [Jurjan-Paul Medema](https://www.linkedin.com/in/jurjanpaulmedema).

The age of steam is dawning. You begin with £1,000,000 in capital — half of it borrowed — and a map drawn from real coastlines, rivers, hills and towns. Connect the towns, haul their mail and passengers, carry coal to the mills and livestock to the cities, float your railroad on the stock market, and out-manoeuvre your rivals in rate wars and takeovers.

It runs in the browser, on a computer or a phone, with mouse, keyboard or touch. It's a tribute, not a copy: none of the original's code, art or sound is used.

## Screenshots

**Laying track.** Point at a destination and the surveyor finds, prices and previews a route before you build it — or lay it square by square the classic way.

![Laying track across the north of England](docs/images/laying-track.png)

**Trains on the line.** Locomotives and rolling stock are drawn in a style of the game's own, each car showing the cargo it carries.

![A train steaming between Hull and Scarborough](docs/images/train-close.png)

**The Railway Times.** Milestones, rivals' moves and the fortunes of your railroad arrive as the news of the day.

![A newspaper announcing the first train into Scarborough](docs/images/railway-times.png)

## The maps

Four scenarios, each starting in its own year and drawn from real geography that zooms smoothly; every new game varies the map a little.

- **Great Britain, 1828** — the real island, from Penzance to Inverness
- **Eastern United States, 1830** — from Maine to Georgia, and the Great Lakes
- **Europe, 1900** — Lisbon to Moscow, Sicily to Trondheim (large: best on a computer)
- **The Netherlands, 1839** — a scenario the original never had

## What's in it

- **Building** — surveyed track with a live price and preview, stations you place and upgrade, no limit on stations or trains.
- **Trains and cargo** — each map's own cargoes, linked into regional supply chains: coal and ore into steel into goods, cotton and wool into textiles, hops into beer, oil into petroleum; the Netherlands adds grain for jenever, dairy and peat.
- **The business** — the stock market with its broker's fee and tender offers, bonds, dividends and stock splits, falling freight rates, the economic climate, rival railroads, rate wars and takeovers.
- **In English and Dutch** — the whole game and its manual; switch at any time, also in the middle of a game.
- **Anywhere** — it plays on desktop and phone, saves to the browser, and can be added to the iPhone Home Screen as a web app.
- **A manual, built in** — an illustrated in-game Help, with search, stands in for the original's printed manual.

## Running it

The live site at [iron-road.jurjan-paul.nl](https://iron-road.jurjan-paul.nl) is exactly this — a static site with no backend. To build and run it yourself from source:

```sh
npm install
npm test                 # unit tests
npm run build            # bundles everything into dist/
node test/run-e2e.mjs    # the full browser test suite (about half an hour)
```

Serve `dist/` with any static file server and open it in a browser.

`npm run pack` additionally writes `dist-standalone/`: a self-contained build for self-hosting, with the game bundle packed into a single asset behind a small loader. Serve it over HTTP (not `file://`).

## Built with

[PixiJS](https://pixijs.com/) for the drawing; esbuild, Node and [Playwright](https://playwright.dev/) for building and testing; Playfair Display and EB Garamond for the type.

## Credits and data

- Coastlines, lakes and rivers of Great Britain, the United States and Europe: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- The coastline of the Netherlands: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database Licence, turned back to 1839 by hand.
- Towns, hills, coalfields and ironworks: placed by hand from their real positions.
- Inspired by Sid Meier's *Railroad Tycoon* (MicroProse, 1990), designed by Sid Meier and Bruce Shelley, itself inspired by the board game *1830*.

Designed, directed and playtested by [Jurjan-Paul Medema](https://www.linkedin.com/in/jurjanpaulmedema), and built with Anthropic's Claude Code (Opus 5.5) in one weeks-long session.

## Licence

MIT © 2026 Jurjan-Paul Medema. See [LICENSE](LICENSE).
