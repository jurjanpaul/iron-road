// Laying track (a surveyed route, or one segment at a time) and tearing it up, at the costs of the day.
import { climate } from './climate.js';
import { DIRS } from './dirs.js';
import { startRateWar, warAt, warBan, banEnds, WAR_BAN_MONTHS } from './ratewars.js';
import { controlledBy } from './stocks.js';
import { hasTrack, buildPath, segmentCost, removeTrackAt, canLeave, linked, segmentSlot, crossesCompetitor } from './track.js';
import { NO_OWNER, YOU } from './world.js';
import { spend, companyName } from './company.js';
import { settleStations } from './stations.js';
import { trackBanned } from './finance.js';
import { tileIndex, tileIndexOf } from './grid.js';

// What building along a path costs now: land and labour follow the economic climate.
export const trackCost = (game, path) => Math.round(path.cost * climate(game).build);

export function trackSegments(world, owner = YOU) {
  let count = 0;
  world.track.forEach((bits, i) => { if (world.trackOwner[i] === owner) for (let d = 0; d < 8; d++) if (bits & (1 << d)) count++; });
  return count / 2;
}

export function layTrack(game, path, owner = YOU) {
  if (!path) return { ok: false, error: 'No route there' };
  if (owner === YOU && trackBanned(game)) return { ok: false, error: 'Since the bankruptcy, no new track until every bond is repaid and there is cash in hand' };
  const [sx, sy] = path.tiles[0];
  if (!hasTrack(game.world, sx, sy, owner)) return { ok: false, error: 'Track must start from your railway' };
  const { world } = game;
  const others = ([x, y]) => world.trackOwner[tileIndex(world, x, y)] !== NO_OWNER && world.trackOwner[tileIndex(world, x, y)] !== owner;
  if (path.tiles.slice(0, -1).some(others) || path.dirs.some((d, k) => crossesCompetitor(world, ...path.tiles[k], d, owner)))
    return { ok: false, error: 'You cannot cross a competitor’s track' };
  // track may end in a competitor's station: that starts a rate war over it, as in the original
  const [ex, ey] = path.tiles.at(-1);
  let target = null;
  if (others([ex, ey])) {
    target = game.stations[world.stationAt[tileIndex(world, ex, ey)]];
    if (!target) return { ok: false, error: 'You cannot join a competitor’s track' };
    const war = warAt(game, target);
    // the challenger may link to the disputed station from another side too: it is still the one war
    if (war && war.owners[0] === owner) target = 'joined';
    else if (war) return { ok: false, error: `There is already a rate war over ${target.name}` };
    const ban = target !== 'joined' && warBan(game, target, owner);
    if (ban) return { ok: false, error: `Having lost the rate war over ${target.name}, ${owner === YOU ? 'you' : companyName(game, owner)} may try again only after ${WAR_BAN_MONTHS} months: from ${banEnds(ban)}` };
    // no rate war between you and a railroad you control
    if (target !== 'joined' && owner === YOU && controlledBy(game, target.owner)) return { ok: false, error: `You control ${companyName(game, target.owner)}: no rate war against yourself` };
    if (target !== 'joined' && target.owner === YOU && controlledBy(game, owner)) return { ok: false, error: `${companyName(game, owner)} is under your control` };
  }
  if (!spend(game, trackCost(game, path), 'track', owner)) return { ok: false, error: 'Not enough cash' };
  // on the books: each new stretch at what it cost (stretches already there cost nothing)
  const build = climate(game).build;
  const fresh = path.dirs.map((d, k) => { const [x, y] = path.tiles[k]; return linked(world, x, y, d) ? null : [segmentSlot(world, x, y, d), Math.round(segmentCost(world, x, y, d) * build)]; });
  buildPath(world, path, owner);
  for (const seg of fresh) if (seg) world.trackValue[seg[0]] = seg[1];
  settleStations(game);
  game.trackVersion++;
  if (target && target !== 'joined') startRateWar(game, target, owner);
  return { ok: true, railhead: { x: ex, y: ey }, rateWar: !!target };
}

export function layStep(game, from, d) {
  const cost = segmentCost(game.world, from.x, from.y, d);
  if (cost === Infinity) return { ok: false, error: 'Cannot build there' };
  if (!canLeave(game.world, from.x, from.y, d)) return { ok: false, error: 'Too sharp a corner — trains turn at most 45° per mile' };
  const to = { x: from.x + DIRS[d][0], y: from.y + DIRS[d][1] };
  return layTrack(game, { tiles: [[from.x, from.y], [to.x, to.y]], dirs: [d], cost: (game.world.track[tileIndexOf(game.world, from)] & (1 << d)) ? 0 : cost });
}

export function tearUp(game, x, y) {
  const i = tileIndex(game.world, x, y);
  if (game.world.stationAt[i] >= 0) return { ok: false, error: 'Stations cannot be demolished' };
  if (game.world.track[i] && game.world.trackOwner[i] !== 0) return { ok: false, error: 'That track is not yours' };
  if (!removeTrackAt(game.world, x, y)) return { ok: false, error: 'No track here' };
  game.trackVersion++;
  return { ok: true };
}
