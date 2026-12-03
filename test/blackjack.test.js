import test from 'node:test';
import assert from 'node:assert/strict';
import { CUT_CARDS, createBlackjackShoe, dealerHits, handTotal, inBetween, settleHand } from '../src/blackjack-engine.js';
import { actions, createSession, newShoe, placeBet, play, nextRound, startRound } from '../src/blackjack-session.js';

const card = rank => ({ rank, suit: 0 });
const cards = (...ranks) => ranks.map(card);
function setup(draws, { between = 0, pad = CUT_CARDS } = {}) {
  const state = createSession();
  state.shoe = [...createBlackjackShoe(n => n - 1).slice(0, pad), ...cards(...draws).reverse()];
  state.shoeNumber = 1;
  placeBet(state, 'main', 1000);
  if (between) placeBet(state, 'between', between);
  return state;
}

test('six decks have 312 unique cards and a hand can cross the cut before reshuffling', () => {
  const shoe = createBlackjackShoe(n => n - 1);
  assert.equal(shoe.length, 312);
  assert.equal(new Set(shoe.map(c => c.id)).size, 312);
  assert.equal(shoe.filter(c => c.rank === 1).length, 24);
  const state = setup([10, 8, 10, 7], { pad: 49 });
  startRound(state, shoe);
  assert.equal(state.shoe.length, 49);
  play(state, 'stand');
  assert.equal(state.shoeNumber, 1);
  nextRound(state);
  placeBet(state, 'main', 1000);
  const order = [...shoe].reverse();
  startRound(state, shoe);
  assert.equal(state.shoeNumber, 2);
  assert.equal(state.shoe.length, 308);
  assert.deepEqual(state.round.hands[0].cards, order.slice(0, 2));
  assert.deepEqual(state.round.dealer, order.slice(2, 4));
  assert.deepEqual([...state.shoe].reverse(), order.slice(4));
});

test('dealer stands on soft 17 and aces become hard when needed', () => {
  assert.deepEqual(handTotal(cards(1, 1, 5)), { total: 17, soft: true });
  assert.deepEqual(handTotal(cards(1, 6, 10)), { total: 17, soft: false });
  assert.equal(dealerHits(cards(1, 5)), true);
  const state = setup([8, 10, 1, 6, 2]);
  startRound(state);
  assert.equal(state.round.dealerVisible, false);
  play(state, 'stand');
  assert.equal(state.round.dealerVisible, true);
  assert.equal(state.round.dealer.length, 2);
  assert.equal(state.round.result.net, 1000);
});

test('manual shoe changes preserve staged bets, balance and results and are blocked during play', () => {
  const state = setup([8, 8, 10, 7], { between: 100 });
  startRound(state);
  const before = structuredClone(state);
  assert.throws(() => newShoe(state), /Finish this round/);
  assert.deepEqual(state, before);
  play(state, 'stand');
  const settled = structuredClone(state);
  const logged = createBlackjackShoe(n => n - 1);
  newShoe(state, logged);
  assert.deepEqual(state, { ...settled, shoe: logged, shoeSize: logged.length, shoeNumber: settled.shoeNumber + 1 });
  nextRound(state);
  placeBet(state, 'main', 2000);
  placeBet(state, 'between', 500);
  const bankroll = state.bankroll;
  newShoe(state);
  assert.equal(state.shoeNumber, 3);
  assert.deepEqual(state.bets, { main: 2000, between: 500 });
  startRound(state);
  assert.equal(state.shoeNumber, 3);
  assert.equal(state.shoe.length, 308);
  assert.equal(state.round.result ? state.bankroll - state.round.result.returned : state.bankroll, bankroll - 2500);
});

test('naturals settle before decisions at 3:2 and two naturals push', () => {
  for (const [draws, net] of [
    [[1, 13, 10, 8], 1500], [[1, 13, 1, 10], 0], [[8, 8, 1, 10], -1000],
  ]) {
    const state = setup(draws);
    startRound(state);
    assert.equal(state.phase, 'settled');
    assert.equal(state.round.dealerVisible, true);
    assert.deepEqual(actions(state), []);
    assert.equal(state.round.result.net, net);
    assert.equal(state.bankroll, 100000 + net);
  }
  assert.equal(settleHand({ cards: cards(7, 7, 7), stake: 100 }, cards(1, 10)).returned, 0);
});

test('late surrender returns half, stays independent of In-Between, and is unavailable after a hit', () => {
  const state = setup([8, 8, 8, 9], { between: 100 });
  startRound(state);
  play(state, 'surrender');
  assert.deepEqual(state.round.result.entries.map(row => row.returned), [500, 3100]);
  assert.equal(state.round.result.net, 2500);
  const hit = setup([4, 8, 10, 7, 3]);
  startRound(hit);
  play(hit, 'hit');
  assert.equal(actions(hit).includes('surrender'), false);
  assert.equal(actions(hit).includes('double'), false);
});

test('In-Between uses exact ranks and an ace high', () => {
  const cases = [
    [[10, 10], 10, 30], [[4, 6], 5, 10], [[13, 10], 12, 6], [[4, 8], 7, 4],
    [[1, 8], 13, 1], [[10, 12], 11, 10], [[1, 12], 13, 10], [[10, 12], 10, -1],
    [[4, 6], 7, -1], [[13, 1], 12, -1], [[10, 11], 10, -1], [[13, 13], 12, -1],
  ];
  for (const [player, upcard, odds] of cases) assert.equal(inBetween(cards(...player), card(upcard)).odds, odds);
  const peek = setup([2, 1, 10, 1], { between: 100 });
  startRound(peek);
  assert.deepEqual(peek.round.result.entries.map(row => row.returned), [0, 200]);
});

test('double after a non-ace split takes one card and split 21 pays even money', () => {
  const state = setup([8, 8, 10, 8, 3, 10, 2]);
  startRound(state);
  play(state, 'split');
  assert.equal(state.round.hands[1].cards.length, 1);
  assert.ok(actions(state).includes('double'));
  assert.ok(!actions(state).includes('surrender'));
  play(state, 'double');
  assert.equal(state.round.hands[0].cards.length, 3);
  assert.equal(state.round.hands[0].stake, 2000);
  assert.equal(state.round.active, 1);
  play(state, 'stand');
  assert.deepEqual(state.round.result.entries.map(row => row.returned), [4000, 0]);
  assert.equal(state.round.result.net, 1000);
});

test('split aces may be re-split but never hit or doubled, with a four-hand cap', () => {
  const state = setup([1, 1, 10, 7, 1, 1, 1, 10, 9, 8]);
  startRound(state);
  play(state, 'split');
  assert.deepEqual(actions(state), ['stand', 'split']);
  assert.throws(() => play(state, 'hit'), /unavailable/);
  assert.throws(() => play(state, 'double'), /unavailable/);
  play(state, 'split');
  assert.deepEqual(actions(state), ['stand', 'split']);
  play(state, 'split');
  assert.equal(state.phase, 'settled');
  assert.equal(state.round.hands.length, 4);
  assert.ok(state.round.hands.every(hand => hand.cards.length === 2 && hand.stake === 1000));
  assert.deepEqual(state.round.hands[1].cards.map(c => c.rank), [1, 10]);
  assert.equal(state.round.result.entries[1].returned, 2000);
});

test('an eligible ace re-split waits for the decision when the balance is empty', () => {
  const state = setup([1, 1, 10, 7, 1, 10, 9, 8]);
  state.bankroll = 2000;
  startRound(state);
  play(state, 'split');
  assert.equal(state.phase, 'player');
  assert.equal(state.round.active, 0);
  assert.deepEqual(actions(state), ['stand']);
  assert.deepEqual(actions(state, { ignoreFunds: true }), ['stand', 'split']);
  state.bankroll += 1000;
  play(state, 'split');
  assert.equal(state.round.hands.length, 3);
});
