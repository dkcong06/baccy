import test from 'node:test';
import assert from 'node:assert/strict';
import { bankerDraws, createShoe, dealRound, payout, settle, total, BETS } from '../src/engine.js';
import { createSession, placeBet, clearBets, undoBet, repeatBets, doubleBets, editBankroll, startRound, revealCard, cardKey, availableCards, nextRound, betTotal, newShoe } from '../src/session.js';

const card = (rank, suit = 0) => ({ rank, suit });
const shoeFor = ranks => [...Array.from({ length: 52 }, () => card(10)), ...ranks.map(rank => card(rank)).reverse()];
const roundFor = ranks => dealRound(shoeFor(ranks));

test('eight-deck shoe has 416 unique cards and 8 of every rank/suit', () => {
  const shoe = createShoe();
  assert.equal(shoe.length, 416);
  assert.equal(new Set(shoe.map(c => c.id)).size, 416);
  for (let rank = 1; rank <= 13; rank++) for (let suit = 0; suit < 4; suit++) assert.equal(shoe.filter(c => c.rank === rank && c.suit === suit).length, 8);
});
test('card values and totals use baccarat values', () => {
  assert.equal(total([card(1), card(9), card(13)]), 0);
  assert.equal(total([card(10), card(11), card(12)]), 0);
  assert.equal(total([card(9), card(7), card(5)]), 1);
});
test('every banker draw-table entry', () => {
  const drawValues = [ [0,1,2,3,4,5,6,7,8,9], [0,1,2,3,4,5,6,7,8,9], [0,1,2,3,4,5,6,7,8,9], [0,1,2,3,4,5,6,7,9], [2,3,4,5,6,7], [4,5,6,7], [6,7], [], [], [] ];
  for (let points = 0; points <= 9; points++) {
    assert.equal(bankerDraws(points), points <= 5);
    for (let third = 0; third <= 9; third++) assert.equal(bankerDraws(points, third), drawValues[points].includes(third), `Banker ${points}, Player third ${third}`);
  }
});
test('natural stops both hands after two cards to Player and then two to Banker', () => {
  const round = roundFor([4, 5, 2, 1, 7, 7]);
  assert.equal(round.natural, true); assert.equal(round.order.length, 4);
  assert.deepEqual(round.player.map(c => c.rank), [4, 5]);
  assert.deepEqual(round.banker.map(c => c.rank), [2, 1]);
  assert.deepEqual(round.order.map(cardKey), ['player-0', 'player-1', 'banker-0', 'banker-1']);
});
test('Player stands on 6, Banker draws on 5; Banker stands on 3 against third-card 8', () => {
  const a = roundFor([3, 3, 2, 3, 1]);
  assert.equal(a.player.length, 2); assert.equal(a.banker.length, 3); assert.equal(a.winner, 'tie');
  const b = roundFor([1, 1, 1, 2, 8]);
  assert.equal(b.player.length, 3); assert.equal(b.banker.length, 2);
});
test('Player and Banker both draw where required', () => {
  const round = roundFor([1, 1, 2, 2, 6, 3]);
  assert.equal(round.order.length, 6); assert.equal(round.playerTotal, 8); assert.equal(round.bankerTotal, 7);
});
test('Banker six main payout is half and Super Six wins on two or three cards', () => {
  const three = roundFor([1, 1, 1, 1, 1, 4]);
  const two = roundFor([1, 1, 3, 3, 1]);
  for (const r of [two, three]) { assert.equal(r.winner, 'banker'); assert.equal(r.bankerTotal, 6); assert.equal(payout('banker', r), .5); assert.equal(payout('superSix', r), 12); }
  assert.equal(three.banker.length, 3); assert.equal(two.banker.length, 2);
  assert.equal(settle({ banker: 100 }, three).returned, 150);
});
test('main bets push on tie; tie pays 8:1 and non-natural Dragon ties lose', () => {
  const round = roundFor([3, 4, 3, 4]);
  assert.equal(round.winner, 'tie');
  assert.equal(payout('player', round), 0); assert.equal(payout('banker', round), 0);
  assert.equal(payout('tie', round), 8); assert.equal(payout('playerDragon', round), -1);
  assert.equal(payout('superSix', round), -1);
});
test('natural Dragon wins override margin; natural ties push both Dragons', () => {
  const win = roundFor([4, 5, 10, 10]);
  assert.equal(payout('playerDragon', win), 1);
  assert.equal(payout('bankerDragon', win), -1);
  const tie = roundFor([4, 5, 4, 5]);
  assert.equal(payout('playerDragon', tie), 0); assert.equal(payout('bankerDragon', tie), 0);
});
test('all Dragon winning margins, both sides, and losing small-margin wins', () => {
  const expected = [-1, -1, -1, -1, 1, 2, 4, 6, 10, 30];
  for (const side of ['player', 'banker']) for (let margin = 1; margin <= 9; margin++) {
    const round = { player: [card(1), card(1)], banker: [card(1), card(1)], natural: false, winner: side, playerTotal: side === 'player' ? margin : 0, bankerTotal: side === 'banker' ? margin : 0 };
    assert.equal(payout(`${side}Dragon`, round), expected[margin]);
    assert.equal(payout(`${side === 'player' ? 'banker' : 'player'}Dragon`, round), -1);
  }
});
test('pairs compare rank, not zero card value; each bet settles independently', () => {
  const round = roundFor([11, 12, 5, 5, 10, 6]);
  assert.equal(payout('playerPair', round), -1); assert.equal(payout('bankerPair', round), 11);
  const result = settle({ banker: 100, superSix: 100, bankerPair: 100, player: 100 }, round);
  assert.equal(result.wagered, 400); assert.equal(result.returned, 150 + 1300 + 1200); assert.equal(result.net, 2250);
});
test('bet ledger handles undo, clear, double, rebet and insufficient funds atomically', () => {
  const s = createSession();
  placeBet(s, 'player', 2500); placeBet(s, 'superSix', 500); undoBet(s);
  assert.equal(betTotal(s), 2500); doubleBets(s); assert.equal(betTotal(s), 5000);
  assert.throws(() => placeBet(s, 'banker', 100000)); assert.equal(betTotal(s), 5000);
  assert.throws(() => placeBet(s, 'player', 25)); assert.throws(() => editBankroll(s, 4999));
  clearBets(s); assert.equal(betTotal(s), 0); editBankroll(s, 12000); assert.equal(s.bankroll, 12000);
  s.previousBets.player = 2500; repeatBets(s); assert.equal(betTotal(s), 2500);
});
test('locked bets, reveal gating, one-time settlement and refresh recovery', () => {
  let s = createSession(); s.shoe = shoeFor([1, 1, 1, 1, 1, 4]);
  placeBet(s, 'banker', 100); startRound(s);
  assert.equal(s.bankroll, 99900); assert.equal(availableCards(s).length, 4);
  assert.throws(() => placeBet(s, 'player', 100)); assert.throws(() => editBankroll(s, 500)); assert.throws(() => newShoe(s));
  assert.equal(revealCard(s, 'banker-2'), false);
  for (const item of s.round.order.slice(0, 4)) revealCard(s, cardKey(item));
  assert.equal(availableCards(s).length, 5); assert.equal(s.phase, 'revealing');
  s = JSON.parse(JSON.stringify(s));
  revealCard(s, 'player-2'); assert.equal(availableCards(s).length, 6);
  revealCard(s, 'banker-2'); assert.equal(s.bankroll, 100050); assert.equal(s.phase, 'settled');
  revealCard(s, 'banker-2'); assert.equal(s.bankroll, 100050); assert.equal(s.history.length, 1);
  nextRound(s); assert.equal(s.phase, 'betting'); assert.equal(betTotal(s), 0);
  repeatBets(s); assert.equal(betTotal(s), 100);
});
test('empty bankroll and empty bets cannot deal; low shoe reshuffles', () => {
  const s = createSession(); assert.throws(() => startRound(s));
  editBankroll(s, 0); assert.throws(() => placeBet(s, 'player', 100));
  editBankroll(s, 1000); placeBet(s, 'player', 100); s.shoe = [card(1)]; startRound(s);
  assert.equal(s.shoeNumber, 1); assert.ok(s.shoe.length >= 410 && s.shoe.length <= 412);
});
test('a hand can cross the one-deck cut and the next deal uses the new shoe', () => {
  const s = createSession();
  s.shoe = shoeFor([4, 5, 2, 3]).slice(3);
  s.shoeNumber = 1;
  const nextShoe = createShoe(n => n - 1);
  assert.equal(s.shoe.length, 53);
  placeBet(s, 'player', 100);
  startRound(s, nextShoe);
  assert.equal(s.shoeNumber, 1);
  assert.equal(s.shoe.length, 49);
  for (const item of s.round.order) revealCard(s, cardKey(item));
  assert.equal(s.phase, 'settled');
  nextRound(s);
  placeBet(s, 'player', 100);
  const expectedRound = dealRound([...nextShoe]);
  startRound(s, nextShoe);
  assert.equal(s.shoeNumber, 2);
  assert.equal(s.history.length, 1);
  assert.deepEqual(s.round, expectedRound);
});
test('a deal with exactly 52 cards remaining starts a new shoe', () => {
  const s = createSession();
  s.shoe = shoeFor([4, 5, 2, 3]).slice(4);
  s.shoeNumber = 1;
  placeBet(s, 'player', 100);
  startRound(s, createShoe(n => n - 1));
  assert.equal(s.shoeNumber, 2);
  assert.equal(s.shoe.length, 416 - s.round.order.length);
});
test('10,000 random rounds satisfy hand bounds and integral payout accounting', () => {
  let shoe = createShoe();
  for (let i = 0; i < 10000; i++) {
    if (shoe.length < 6) shoe = createShoe();
    const round = dealRound(shoe);
    for (const side of ['player', 'banker']) { assert.ok(round[side].length >= 2 && round[side].length <= 3); assert.ok(round[`${side}Total`] >= 0 && round[`${side}Total`] <= 9); }
    if (round.natural) assert.equal(round.order.length, 4);
    const result = settle(Object.fromEntries(BETS.map(key => [key, 100])), round);
    assert.ok(Number.isSafeInteger(result.returned)); assert.equal(result.net, result.returned - 800);
  }
});
