import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, normalizeGameStorage, readGameStorage } from '../site/play/storage.mjs';

const ids = ['242', '229', '2B2', '225', '25B'];
const day = '2026-11-30';
const otherDay = '2026-11-29';
const round = { id: ids[0], pts: 1000, d: 440, hint: false, reason: '', guess: { lat: 48.85, lon: 2.35 } };
const game = { ids, rounds: [round], progress: null };

test('unreadable JSON and non-object roots recover independently from absent or inaccessible storage', () => {
  const clean = normalizeGameStorage({}).data;
  for (const raw of ['{', 'null', '[]', '"settings"', '24', 'true']) {
    assert.deepEqual(readGameStorage(() => raw), { data: clean, repaired: true }, raw);
  }
  assert.deepEqual(readGameStorage(() => null), { data: null, repaired: false });
  assert.deepEqual(readGameStorage(() => { throw new Error('Storage disabled'); }), { data: null, repaired: false });
});

test('bad top-level fields are repaired without discarding valid settings or matches', () => {
  const { data, repaired } = normalizeGameStorage({
    days: null,
    seen: [null, '242', {}, '229'],
    best: 1200,
    settings: { timer: 30, area: [], arr: 45, modes: { blink: true, nozoom: 'false' } },
    active: { ...game, key: 'free', settings: { area: 'quartier', arr: 2, modes: [] } },
  });
  assert.equal(repaired, true);
  assert.deepEqual(data.days, {});
  assert.deepEqual(data.seen, ['242', '229']);
  assert.equal(data.best, 1200);
  assert.deepEqual(data.settings, { ...DEFAULT_SETTINGS, timer: 30, modes: { ...DEFAULT_SETTINGS.modes, blink: true } });
  assert.deepEqual(data.active.rounds, [round]);
  assert.deepEqual(data.active.settings, { ...DEFAULT_SETTINGS, area: 'quartier', arr: 2 });
  for (const settings of [null, [], 1]) {
    assert.deepEqual(normalizeGameStorage({ settings }).data.settings, DEFAULT_SETTINGS);
  }
  for (const modes of [null, [], 1]) {
    assert.deepEqual(normalizeGameStorage({ settings: { timer: 60, modes } }).data.settings, { ...DEFAULT_SETTINGS, timer: 60 });
  }
});

test('daily repair retains a valid day, restarts an incomplete sequence, and drops an unreadable day', () => {
  const { data, repaired } = normalizeGameStorage({
    days: { [day]: { ids, progress: { hint: true } }, [otherDay]: game, '2026-11-28': null },
  });
  assert.equal(repaired, true);
  assert.deepEqual(data.days[day], { ids, rounds: [], progress: null });
  assert.deepEqual(data.days[otherDay], game);
  assert.equal(data.days['2026-11-28'], undefined);
});

test('malformed rounds keep their valid prefix but never move a draft to a different photo', () => {
  const { data, repaired } = normalizeGameStorage({
    days: {
      [day]: { ids, rounds: [round, { ...round, id: ids[1], pts: '5000' }, { ...round, id: ids[2] }], progress: { guess: round.guess } },
    },
    active: { ...game, key: 'free', ids: 'not-an-array' },
    challenge: { ...game, key: '?defi=' + ids.join('.') },
  });
  assert.equal(repaired, true);
  assert.deepEqual(data.days[day], game);
  assert.equal(data.active, null);
  assert.deepEqual(data.challenge.rounds, [round]);
  assert.equal(normalizeGameStorage({ challenge: { ...game, key: '?defi=other' } }).data.challenge, null);
});

test('valid storage round-trips and bogus coordinates and timestamps never reach the map or timer', () => {
  const now = 1_798_000_000_000;
  const valid = normalizeGameStorage({ days: { [day]: game }, best: 1000 }, now).data;
  assert.deepEqual(normalizeGameStorage(JSON.parse(JSON.stringify(valid)), now), { data: valid, repaired: false });
  const result = normalizeGameStorage({
    days: { [day]: { ...game, progress: { guess: { lat: '48.8', lon: 2 }, hint: 1, stripX: -5, deadline: now + 90_000, blinkEnds: now + 3001 } } },
  }, now);
  assert.equal(result.repaired, true);
  assert.deepEqual(result.data.days[day].progress, { guess: null, hintCost: 0, hintOpen: false, stripX: null, deadline: null, blinkEnds: null });
});

test('old paid previews migrate and a hidden full reveal retains its cost after reload', () => {
  const match = (progress) => ({ days: { [day]: { ...game, progress } } });
  const old = normalizeGameStorage(match({ hint: true }), 0);
  assert.equal(old.repaired, false);
  assert.equal(old.data.days[day].progress.hintCost, 500);
  assert.equal(old.data.days[day].progress.hintOpen, true);

  const full = normalizeGameStorage(match({ hintCost: 1000, hintOpen: false }), 0);
  const restored = readGameStorage(() => JSON.stringify(full.data));
  assert.equal(restored.repaired, false);
  assert.equal(restored.data.days[day].progress.hintCost, 1000);
  assert.equal(restored.data.days[day].progress.hintOpen, false);
});
