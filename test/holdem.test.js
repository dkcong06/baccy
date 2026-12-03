import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, dealHoldem, evaluateFive, evaluateBest, compareHands, flopDraw, pocketBonus, settleHoldem, ODDS, BAD_BEAT, TRIPS } from '../src/holdem-engine.js';
import { createSession, migrateUltimateSession, placeBet, undoBet, clearBets, repeatBets, doubleBets, editBankroll, startHand, availableKeys, revealCard, revealStage, decide, nextHand, betTotal } from '../src/holdem-session.js';

function cards(text) {
  return text.split(' ').map(s => {
    const suit = 'SHCD'.indexOf(s.at(-1)), face = s.slice(0, -1);
    const rank = ({ A: 1, K: 13, Q: 12, J: 11, T: 10 })[face] || Number(face);
    return { rank, suit, id: `${suit}-${rank}` };
  });
}
function round(p, d, b) {
  const r = { player: cards(p), dealer: cards(d), board: cards(b) };
  assert.equal(new Set([...r.player, ...r.dealer, ...r.board].map(c => c.id)).size, 9, 'Test fixture must contain unique cards');
  return r;
}
const winningPair = () => round('AS AH', 'KS KH', '2C 4H 7D 9S JC');
const losingHigh = () => round('3S 5H', 'AS QH', '2C 4H 7D 9S JC');
const tripsBeat = () => round('AS AH', 'KS KH', 'AC KD 2C 3H 4D');
const royalBoard = () => round('2C 3D', '4C 5D', 'AS KS QS JS TS');
const hiddenRoyal = () => round('AS KS', '4H 5H', 'QS JS TS 2C 3D');
const bets = () => ({ ante: 100, odds: 100, play: 300 });
const entry = (result, key) => result.entries.find(e => e.key === key);

test('Hold’em deck is 52 unique cards; deal consumes nine cards plus three burns', () => {
  const deck = createDeck(), before = [...deck]; const r = dealHoldem(deck);
  assert.equal(new Set(before.map(c => c.id)).size, 52); assert.equal(deck.length, 40);
  assert.deepEqual(r.player, [before[51], before[50]]); assert.deepEqual(r.dealer, [before[49], before[48]]);
  assert.deepEqual(r.board, [before[46], before[45], before[44], before[42], before[40]]);
});
test('Hold’em deals from the supplied deck in order, including the three burns', () => {
  const state = createSession();
  placeBet(state, 'ante', 100);
  const deck = createDeck(n => n - 1);
  const order = [...deck].reverse();
  startHand(state, null, deck);
  assert.equal(state.hands, 1);
  assert.deepEqual(state.round.player, [order[0], order[1]]);
  assert.deepEqual(state.round.dealer, [order[2], order[3]]);
  assert.deepEqual(state.round.board, [order[5], order[6], order[7], order[9], order[11]]);
});
test('every five-card poker category and ace-low straight', () => {
  const fixtures = ['AS KD 9C 6H 3S', 'AS AD 9C 6H 3S', 'AS AD 9C 9H 3S', 'AS AD AC 6H 3S', 'AS 2D 3C 4H 5S', 'AS JS 9S 6S 3S', 'AS AD AC 6H 6S', 'AS AD AC AH 3S', '9S TS JS QS KS', 'TS JS QS KS AS'];
  fixtures.forEach((f, i) => assert.equal(evaluateFive(cards(f)).category, i));
  assert.deepEqual(evaluateFive(cards(fixtures[4])).score, [4, 5]);
  assert.equal(evaluateFive(cards('QS KS AS 2S 3S')).category, 5, 'Aces cannot wrap a straight');
});
test('kickers, flush ordering, two-pair ordering, and suits never break ties', () => {
  const cmp = (a, b) => compareHands(evaluateFive(cards(a)), evaluateFive(cards(b)));
  assert.equal(cmp('AS AD KH QC 9S', 'AC AH KS QD 8S'), 1);
  assert.equal(cmp('AS AD 2H 2C KS', 'KC KH QD QC AS'), 1);
  assert.equal(cmp('AS JS 9S 6S 3S', 'AH JH 9H 5H 4H'), 1);
  assert.equal(cmp('AS 2D 3C 4H 5S', '2S 3D 4C 5H 6S'), -1);
  assert.equal(cmp('AS KD QC JH 9S', 'AH KC QD JS 9C'), 0);
  assert.equal(cmp('AS AD AC AH KS', 'AS AD AC AH QS'), 1);
});
test('seven-card evaluation selects correct full house from two trips and best of three pairs', () => {
  assert.deepEqual(evaluateBest(cards('AS AH AC KS KH KC 2D')).score, [6, 14, 13]);
  assert.deepEqual(evaluateBest(cards('AS AH KS KH QS QH JD')).score, [2, 14, 13, 12]);
  assert.deepEqual(evaluateBest(cards('AS 2S 3S 4S 5S 6S KH')).score, [8, 6]);
  assert.equal(evaluateBest(cards('2C 3D AS KS QS JS TS')).category, 9);
});
test('all 2,598,960 five-card combinations match the poker category and Flop Draw counts', () => {
  const deck = createDeck(i => i - 1), counts = Array(10).fill(0);
  const flopCounts = { 400: 0, 100: 0, 60: 0, 10: 0, 7: 0, 4: 0, '-1': 0 };
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++)
    for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) {
      const hand = [deck[a], deck[b], deck[c], deck[d], deck[e]];
      counts[evaluateFive(hand).category]++;
      flopCounts[flopDraw(hand).odds]++;
    }
  assert.deepEqual(counts, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4]);
  assert.deepEqual(flopCounts, { 400: 40, 100: 1688, 60: 5808, 10: 9600, 7: 84672, 4: 253008, '-1': 2244144 });
  const returned = Object.entries(flopCounts).reduce((sum, [odds, count]) => sum + (Number(odds) + 1) * count, 0);
  assert.equal(2598960 - returned, 10128);
});
test('qualified dealer: player win pays Ante/Play, low winning Odds pushes', () => {
  const result = settleHoldem(bets(), winningPair());
  assert.equal(result.winner, 'player'); assert.equal(result.qualifies, true);
  assert.equal(entry(result, 'ante').returned, 200); assert.equal(entry(result, 'play').returned, 600);
  assert.equal(entry(result, 'odds').returned, 100); assert.equal(result.net, 400);
});
test('qualified dealer win loses Ante, Odds, and Play', () => {
  const r = winningPair(); [r.player, r.dealer] = [r.dealer, r.player];
  const result = settleHoldem(bets(), r);
  assert.equal(result.returned, 0); assert.equal(result.net, -500);
});
test('unqualified dealer pushes Ante even when player loses', () => {
  const result = settleHoldem(bets(), losingHigh());
  assert.equal(result.qualifies, false); assert.equal(result.winner, 'dealer');
  assert.equal(entry(result, 'ante').returned, 100); assert.equal(entry(result, 'play').returned, 0); assert.equal(entry(result, 'odds').returned, 0);
});
test('unqualified dealer does not suppress winning Odds/Play; half-dollar payout is exact', () => {
  const r = round('AS 6S', 'KH QC', '2S 8S JS 3H 4D');
  const result = settleHoldem(bets(), r);
  assert.equal(result.qualifies, false); assert.equal(result.player.category, 5);
  assert.equal(entry(result, 'odds').returned, 250); assert.equal(entry(result, 'play').returned, 600); assert.equal(entry(result, 'ante').returned, 100);
});
test('a shared royal ties the main wagers and pays Trips Plus 100:1', () => {
  const result = settleHoldem({ ...bets(), trips: 100, pocket: 100 }, royalBoard());
  assert.equal(result.winner, 'tie');
  for (const key of ['ante', 'odds', 'play']) assert.equal(entry(result, key).net, 0);
  assert.equal(entry(result, 'trips').returned, 10100);
  assert.equal(entry(result, 'pocket').returned, 0);
});
test('a winning royal pays Odds 500:1', () => {
  const result = settleHoldem({ ...bets(), pocket: 100 }, hiddenRoyal());
  assert.equal(entry(result, 'odds').returned, 50100);
  assert.equal(entry(result, 'pocket').returned, 2100);
});
test('Odds pays Bad Beat only when the player loses with a straight or better', () => {
  const hand = round('6H KD', '6S 7D', '2C 3H 4D 5S 9C');
  const loss = settleHoldem(bets(), hand);
  assert.equal(loss.winner, 'dealer');
  assert.equal(entry(loss, 'odds').returned, 600);
  assert.match(entry(loss, 'odds').detail, /Bad Beat/);
  assert.equal(entry(loss, 'ante').returned, 0);
  assert.equal(entry(loss, 'play').returned, 0);
  [hand.player, hand.dealer] = [hand.dealer, hand.player];
  assert.equal(entry(settleHoldem(bets(), hand), 'odds').returned, 200);
  const trips = tripsBeat();
  [trips.player, trips.dealer] = [trips.dealer, trips.player];
  assert.equal(entry(settleHoldem(bets(), trips), 'odds').returned, 0);
});
test('pictured paytables use their exact profit odds', () => {
  assert.deepEqual(ODDS, { 4: 1, 5: 1.5, 6: 3, 7: 10, 8: 50, 9: 500 });
  assert.deepEqual(BAD_BEAT, { 4: 5, 5: 8, 6: 10, 7: 50, 8: 500 });
  assert.deepEqual(TRIPS, { 3: 3, 4: 4, 5: 7, 6: 8, 7: 30, 8: 40, 9: 100 });
});
test('fold loses Ante and Odds while Trips Plus and Pocket Bonus still settle', () => {
  const result = settleHoldem({ ante: 100, odds: 100, trips: 100, pocket: 100 }, tripsBeat(), { folded: true });
  for (const key of ['ante', 'odds']) assert.equal(entry(result, key).returned, 0);
  assert.equal(entry(result, 'trips').returned, 400);
  assert.equal(entry(result, 'pocket').returned, 3100);
  const straight = round('6H KD', '6S 7D', '2C 3H 4D 5S 9C');
  assert.equal(entry(settleHoldem({ odds: 100 }, straight, { folded: true }), 'odds').returned, 0);
});
test('Pocket Bonus pays only on the original pocket cards', () => {
  const fixtures = [['AS AH', 30], ['AS KS', 20], ['AS QS', 20], ['AS JS', 20], ['AS KH', 10], ['QH AS', 10], ['AS JH', 10], ['KS KH', 5], ['TS TH', 5], ['2S 2H', 5], ['AS TS', -1], ['KS QS', -1]];
  for (const [hand, odds] of fixtures) assert.equal(pocketBonus(cards(hand)), odds);
});
test('Flop Draw pays the highest tier and uses distinct legal completing ranks', () => {
  const fixtures = [
    ['AS KS QS JS TS', 400, 'Made straight flush'],
    ['2S 3S 4S 5S 6S', 400, 'Made straight flush'],
    ['2S 3S 4S 5S KH', 100, 'Open-ended straight flush draw'],
    ['2S 4S 5S 6S 8S', 100, 'Open-ended straight flush draw'],
    ['2S 3S 4H 5S 6S', 60, 'Gutshot straight flush draw'],
    ['AS 2S 3S 4S KH', 60, 'Gutshot straight flush draw'],
    ['AS 2H 3S 4D 5S', 10, 'Made straight'],
    ['2S 4H 5C 6D 8S', 7, 'Open-ended straight draw'],
    ['2S 4H 5D 6C 6H', 4, 'Gutshot straight draw'],
    ['QS KS AS 2S 3S', -1, 'No qualifying draw or straight'],
  ];
  for (const [hand, odds, detail] of fixtures) assert.deepEqual(flopDraw(cards(hand)), { odds, detail }, hand);
});
test('Flop Draw credits the third reveal once, including across reload and a later fold', () => {
  let s = createSession();
  editBankroll(s, 300);
  placeBet(s, 'ante', 100);
  placeBet(s, 'flop', 100);
  startHand(s, hiddenRoyal());
  revealStage(s);
  assert.equal(s.bankroll, 0);
  decide(s, 'check');
  assert.equal(revealCard(s, 'board-3'), false);
  assert.equal(revealCard(s, 'dealer-0'), false);
  revealCard(s, 'board-0');
  revealCard(s, 'board-1');
  assert.equal(s.flopResult, null);
  assert.equal(s.bankroll, 0);
  assert.equal(s.net, 0);
  s = JSON.parse(JSON.stringify(s));
  revealCard(s, 'board-2');
  assert.equal(s.phase, 'decision');
  assert.equal(s.bankroll, 40100);
  assert.equal(s.net, 40000);
  assert.equal(s.history.length, 0);
  assert.equal(s.result, null);
  s = JSON.parse(JSON.stringify(s));
  revealStage(s);
  assert.equal(s.bankroll, 40100);
  decide(s, 'check');
  revealStage(s);
  decide(s, 'fold');
  revealStage(s);
  assert.deepEqual(entry(s.result, 'flop'), s.flopResult);
  assert.equal(s.result.returned, 40100);
  assert.equal(s.history[0].net, 39800);
  assert.equal(s.net, 39800);
  assert.equal(s.bankroll, 40100);
  nextHand(s);
  assert.equal(s.flopResult, null);
  repeatBets(s);
  assert.equal(s.bets.flop, 100);
});
test('a losing Flop Draw stays lost when the turn and river make a straight', () => {
  const s = createSession();
  const hand = round('2S 7H', '3S 4H', 'AC TD 8C 9D JS');
  placeBet(s, 'ante', 100);
  placeBet(s, 'flop', 100);
  startHand(s, hand);
  revealStage(s);
  decide(s, '4');
  revealStage(s);
  assert.equal(s.flopResult.returned, 0);
  assert.equal(s.net, -100);
  assert.equal(s.bankroll, 99300);
  decide(s, 'continue');
  revealStage(s);
  decide(s, 'continue');
  revealStage(s);
  assert.equal(s.result.player.name, 'Straight');
  assert.equal(entry(s.result, 'flop').net, -100);
  assert.equal(s.net, s.result.net);
  assert.equal(s.bankroll, 100000 + s.result.net);
});
test('paired Ante and Odds, undo and double, and opening-wager limits', () => {
  const s = createSession();
  placeBet(s, 'ante', 2500);
  assert.equal(betTotal(s), 5000);
  placeBet(s, 'odds', 500);
  assert.equal(s.bets.ante, 3000);
  undoBet(s);
  assert.equal(s.bets.odds, 2500);
  assert.throws(() => placeBet(s, 'pocket', 100), /Unknown bet/);
  placeBet(s, 'flop', 100);
  doubleBets(s);
  assert.equal(s.bets.ante, 5000);
  assert.equal(s.bets.flop, 200);
  undoBet(s);
  assert.equal(s.bets.ante, 2500);
  const before = JSON.stringify(s);
  assert.throws(() => placeBet(s, 'ante', 50000));
  assert.equal(JSON.stringify(s), before);
  assert.throws(() => editBankroll(s, 100));
  clearBets(s);
  editBankroll(s, 200);
  placeBet(s, 'ante', 100);
  assert.throws(() => placeBet(s, 'trips', 100));
  assert.throws(() => doubleBets(s));
  startHand(s, winningPair());
  assert.equal(s.bankroll, 0);
});
test('preflop raise path prevents early card access, extra Play bets, and premature settlement', () => {
  const s = createSession(); placeBet(s, 'ante', 100); startHand(s, winningPair());
  assert.equal(s.bankroll, 99800); assert.deepEqual(availableKeys(s), ['player-0', 'player-1']);
  assert.equal(revealCard(s, 'dealer-0'), false); assert.equal(revealCard(s, 'board-0'), false);
  assert.throws(() => decide(s, '4')); revealStage(s); assert.equal(s.phase, 'decision');
  assert.throws(() => decide(s, '2')); assert.throws(() => decide(s, 'fold')); assert.throws(() => placeBet(s, 'trips', 100));
  decide(s, '4'); assert.equal(s.bankroll, 99400); assert.equal(s.stage, 'flop');
  revealStage(s); assert.throws(() => decide(s, '2')); decide(s, 'continue');
  revealStage(s); assert.equal(s.result, null); decide(s, 'continue');
  revealCard(s, 'dealer-0'); assert.equal(s.result, null); revealCard(s, 'dealer-1');
  assert.equal(s.phase, 'settled'); assert.equal(s.bankroll, 100500); assert.equal(s.net, 500);
  revealStage(s); assert.equal(s.bankroll, 100500); assert.equal(s.history.length, 1);
  nextHand(s); repeatBets(s); assert.equal(s.bets.ante, 100); assert.equal(s.bets.play, 0);
});
test('check/check/river paths, fold and reload preserve committed money', () => {
  for (const riverAction of ['1', 'fold']) {
    let s = createSession(); placeBet(s, 'ante', 100); startHand(s, winningPair());
    revealStage(s); decide(s, 'check'); revealStage(s); decide(s, 'check');
    s = JSON.parse(JSON.stringify(s)); revealStage(s); assert.throws(() => decide(s, 'check')); decide(s, riverAction); revealStage(s);
    assert.equal(s.phase, 'settled'); assert.equal(s.net, riverAction === '1' ? 200 : -200);
  }
});
test('check/flop 2x and preflop 3x paths are accepted', () => {
  for (const multiplier of [2, 3]) {
    const s = createSession(); placeBet(s, 'ante', 100); startHand(s, winningPair()); revealStage(s);
    if (multiplier === 2) { decide(s, 'check'); revealStage(s); }
    decide(s, String(multiplier)); assert.equal(s.bets.play, multiplier * 100);
  }
});
test('migration credits unresolved Ultimate wagers once the new save is created', () => {
  const old = { version: 1, bankroll: 99100, phase: 'decision', bets: { ante: 100, blind: 100, play: 400, trips: 300 } };
  const snapshot = JSON.stringify(old);
  const migrated = migrateUltimateSession(old);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.bankroll, 100000);
  assert.equal(migrated.phase, 'betting');
  assert.equal(betTotal(migrated), 0);
  assert.equal(JSON.stringify(old), snapshot);
  assert.equal(migrateUltimateSession({ ...old, phase: 'settled' }).bankroll, 99100);
});
test('zero Ante and active bankroll edits are rejected', () => {
  const s = createSession();
  assert.throws(() => startHand(s));
  placeBet(s, 'ante', 100);
  startHand(s, winningPair());
  assert.throws(() => editBankroll(s, 100000));
});
