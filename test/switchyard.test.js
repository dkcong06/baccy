import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, evaluateGrid, pendingBonus, returnOdds, SIGNAL, spin, WILD, WRENCH } from '../src/switchyard-engine.js';

function fixedSpin(state, stake, cells) {
  let index = 0;
  spin(state, stake, () => cells[index++] ?? 0);
}

test('ways count all matches on consecutive reels, at the longest award for each symbol', () => {
  const result = evaluateGrid([
    [0, 0, SIGNAL], [WILD, 0, 0], [0, WILD, SIGNAL], [0, 1, SIGNAL], [1, 0, SIGNAL],
  ]);
  assert.deepEqual(result, { wins: [{ symbol: 0, reels: 5, ways: 12, credits: 468 }], scatters: { [SIGNAL]: 4, [WRENCH]: 0 } });

  const gap = evaluateGrid([[0, 0, 1], [0, 0, 1], [WILD, 1, 2], [2, 3, 4], [0, 0, 0]]);
  assert.deepEqual(gap.wins, [
    { symbol: 0, reels: 3, ways: 4, credits: 28 },
    { symbol: 1, reels: 3, ways: 2, credits: 24 },
  ]);
});

test('five Signals across two reels and three Wrenches across one reel each unlock their own feature', () => {
  const signals = createSession(500);
  fixedSpin(signals, 500, [34, 34, 34, 34, 34]);
  assert.deepEqual(signals.round.triggers, [SIGNAL]);
  assert.deepEqual(pendingBonus(signals).map(spin => spin.multiplier), [1, 1, 2, 2, 3]);

  const wrenches = createSession(500);
  fixedSpin(wrenches, 500, [38, 38, 38]);
  assert.deepEqual(wrenches.round.triggers, [WRENCH]);
  assert.deepEqual(pendingBonus(wrenches).map(spin => spin.multiplier), [2, 3, 5]);
});

test('both bonuses stack in order, lock the stake, and do not retrigger on free spins', () => {
  const state = createSession(500);
  // One Bolt on the first reel and two on each inner reel are still payable.
  const triggers = [34, 34, 0, 34, 0, 0, 34, 0, 0, 34, 0, 0, 38, 38, 38];
  fixedSpin(state, 500, triggers);
  assert.deepEqual(state.round.triggers, [SIGNAL, WRENCH]);
  assert.deepEqual(pendingBonus(state).map(spin => spin.symbol), [SIGNAL, SIGNAL, SIGNAL, SIGNAL, SIGNAL, WRENCH, WRENCH, WRENCH]);
  assert.equal(state.bonusStake, 500);
  const baseAward = 1 * 2 * 2 * 2 * 18 * 5;
  assert.equal(state.bankroll, baseAward);
  const multipliers = [1, 1, 2, 2, 3, 2, 3, 5];
  for (const [i, multiplier] of multipliers.entries()) {
    const before = state.bankroll;
    fixedSpin(state, 50000, triggers);
    assert.deepEqual(state.round.triggers, []);
    assert.equal(state.round.paid, false);
    assert.equal(state.round.stake, 500);
    assert.equal(state.round.multiplier, multiplier);
    const finalProjectSpin = i === 4 || i === 7;
    const buildingAward = finalProjectSpin ? 1500 : 0;
    assert.equal(state.round.project.award, buildingAward);
    assert.equal(state.bankroll - before, baseAward * multiplier + buildingAward);
    if (i === 4) assert.equal(state.buildParts, 0);
    assert.equal(pendingBonus(state).length, multipliers.length - i - 1);
  }
  assert.equal(state.bonusStake, 0);
  assert.equal(state.net, state.bankroll - 500);
});

test('building parts carry across spins and reload, and pay only the highest tier at completion', () => {
  const state = createSession(500);
  fixedSpin(state, 500, [38, 38, 38]);
  assert.equal(state.buildParts, 0);
  fixedSpin(state, 0, [34, 34, 34, 38]);
  assert.deepEqual(state.round.project, { symbol: WRENCH, parts: 4, tier: 1, complete: false, award: 0 });
  const resumed = JSON.parse(JSON.stringify(state));
  fixedSpin(resumed, 0, [34, 34, 38]);
  assert.deepEqual(resumed.round.project, { symbol: WRENCH, parts: 7, tier: 2, complete: false, award: 0 });
  const before = resumed.bankroll;
  fixedSpin(resumed, 0, Array(15).fill(38));
  assert.deepEqual(resumed.round.project, { symbol: WRENCH, parts: 22, tier: 3, complete: true, award: 1500 });
  assert.equal(resumed.bankroll - before, 1500);
  assert.equal(resumed.buildParts, null);
});

test('four Signals and two Wrenches are below threshold and invalid stakes are rejected', () => {
  const state = createSession(100);
  for (const stake of [0, 150, 500]) {
    assert.throws(() => spin(state, stake, () => assert.fail('An invalid stake must not draw')), /available bankroll/);
  }
  fixedSpin(state, 100, [34, 34, 34, 34, 38, 38]);
  assert.equal(state.round.payout, 0);
  assert.equal(state.bankroll, 0);
  assert.equal(pendingBonus(state).length, 0);
});

test('a saved original Signal Run completes at its originally awarded stake and multipliers', () => {
  const state = { ...createSession(0), bonusSpins: undefined, freeSpins: 2, bonusStake: 500 };
  fixedSpin(state, 0, []);
  assert.equal(state.round.multiplier, 2);
  assert.equal(state.round.stake, 500);
  assert.equal(state.round.project, null);
  assert.deepEqual(pendingBonus(state), [{ symbol: SIGNAL, multiplier: 3 }]);
});

test('exact total return including free spins has a positive edge below 0.5%', () => {
  const { numerator, denominator } = returnOdds();
  const edge = denominator - numerator;
  assert.ok(edge > 0n && edge * 200n < denominator);
  assert.equal((Number(edge) / Number(denominator) * 100).toFixed(4), '0.3998');
});
