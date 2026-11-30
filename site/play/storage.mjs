import { isDailyDate, ROUNDS } from './daily.mjs';

export const MAX_POINTS = 5000;
export const HINT_PEEK_COST = 500;
export const HINT_FULL_COST = 1000;
export const DEFAULT_SETTINGS = {
  timer: 0,
  area: 'paris',
  arr: 11,
  modes: { blink: false, mono: false, nozoom: false, nolabels: false },
};

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const isScore = (value, max) => Number.isInteger(value) && inRange(value, 0, max);

export function normalizeGameStorage(raw, now = Date.now()) {
  let repaired = false;
  function recover(value, valid, fallback) {
    if (valid(value)) return value;
    if (value !== undefined) repaired = true;
    return fallback;
  }

  function settings(value) {
    const source = recover(value, isRecord, {});
    const modes = recover(source.modes, isRecord, {});
    return {
      timer: recover(source.timer, (timer) => [0, 30, 60].includes(timer), DEFAULT_SETTINGS.timer),
      area: recover(source.area, (area) => ['paris', 'quartier'].includes(area), DEFAULT_SETTINGS.area),
      arr: recover(source.arr, (arr) => Number.isInteger(arr) && inRange(arr, 1, 20), DEFAULT_SETTINGS.arr),
      modes: Object.fromEntries(Object.keys(DEFAULT_SETTINGS.modes).map((mode) => [
        mode, recover(modes[mode], (enabled) => typeof enabled === 'boolean', false),
      ])),
    };
  }

  function position(value) {
    const valid = recover(value, (point) => point === null || (
      isRecord(point) && inRange(point.lat, -90, 90) && inRange(point.lon, -180, 180)
    ), null);
    return valid && { lat: valid.lat, lon: valid.lon };
  }

  function progress(value) {
    const source = recover(value, (entry) => entry === null || isRecord(entry), null);
    if (!source) return null;
    const legacyHint = recover(source.hint, (hint) => typeof hint === 'boolean', false);
    const hintCost = recover(source.hintCost, (cost) => [0, HINT_PEEK_COST, HINT_FULL_COST].includes(cost),
      legacyHint ? HINT_PEEK_COST : 0);
    const hintOpen = recover(source.hintOpen, (open) => typeof open === 'boolean', hintCost > 0);
    return {
      guess: position(source.guess),
      hintCost,
      hintOpen: hintCost > 0 && hintOpen,
      stripX: recover(source.stripX, (x) => x === null || inRange(x, 0, 0.76), null),
      deadline: recover(source.deadline, (time) => time === null || Number.isSafeInteger(time) && inRange(time, 0, now + 60_000), null),
      blinkEnds: recover(source.blinkEnds, (time) => time === null || Number.isSafeInteger(time) && inRange(time, 0, now + 3000), null),
    };
  }

  function game(value) {
    const source = recover(value, (entry) => entry === null || isRecord(entry), null);
    if (!source) return null;
    const ids = recover(source.ids, (list) => Array.isArray(list) && list.length === ROUNDS
      && list.every(isId) && new Set(list).size === ROUNDS, null);
    if (!ids) {
      repaired = true;
      return null;
    }
    const rounds = [];
    const originals = recover(source.rounds, Array.isArray, []);
    if (!Array.isArray(source.rounds) || originals.length > ROUNDS) repaired = true;
    for (const [index, round] of originals.slice(0, ROUNDS).entries()) {
      if (!isRecord(round) || round.id !== ids[index] || !isScore(round.pts, MAX_POINTS)
        || (round.d !== null && !Number.isSafeInteger(round.d)) || (round.d ?? 0) < 0) {
        repaired = true;
        break;
      }
      rounds.push({
        id: round.id,
        pts: round.pts,
        d: round.d,
        hint: recover(round.hint, (hint) => typeof hint === 'boolean', false),
        ...(round.hintCost === undefined ? {} : {
          hintCost: recover(round.hintCost, (cost) => [0, HINT_PEEK_COST, HINT_FULL_COST].includes(cost), 0),
        }),
        reason: recover(round.reason, (reason) => ['', 'time', 'photo'].includes(reason), ''),
        guess: position(round.guess),
      });
    }
    // A draft belongs to the first unscored photo. Drop it if the saved sequence was interrupted.
    const draft = Array.isArray(source.rounds) && rounds.length === originals.length && rounds.length < ROUNDS
      ? progress(source.progress) : null;
    return { ids, rounds, progress: draft };
  }

  function resumable(value, challenge) {
    const record = game(value);
    if (!record) return null;
    const key = value.key;
    const validKey = challenge ? typeof key === 'string' && key.startsWith('?')
      && new URLSearchParams(key).get('defi') === record.ids.join('.') : key === 'free';
    if (!validKey) {
      repaired = true;
      return null;
    }
    return { ...record, key, settings: settings(value.settings) };
  }

  const source = recover(raw, isRecord, {});
  const days = {};
  for (const [date, entry] of Object.entries(recover(source.days, isRecord, {}))) {
    const record = isDailyDate(date, date) && game(entry);
    if (record) days[date] = record;
    else repaired = true;
  }
  const seen = recover(source.seen, Array.isArray, []);
  const validSeen = seen.filter(isId).slice(-600);
  if (validSeen.length !== seen.length) repaired = true;
  const data = {
    days,
    seen: validSeen,
    best: recover(source.best, (best) => isScore(best, ROUNDS * MAX_POINTS), 0),
    settings: settings(source.settings),
    active: resumable(source.active, false),
    challenge: resumable(source.challenge, true),
  };
  return { data, repaired };
}

export function readGameStorage(getItem) {
  let raw;
  try {
    raw = getItem();
  } catch {
    return { data: null, repaired: false };
  }
  if (raw === null) return { data: null, repaired: false };
  try {
    return normalizeGameStorage(JSON.parse(raw));
  } catch {
    return { ...normalizeGameStorage({}), repaired: true };
  }
}
