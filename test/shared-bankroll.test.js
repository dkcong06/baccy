import test from 'node:test';
import assert from 'node:assert/strict';
import { CASINO_STORAGE, createCasino, readCasino, tableView, updateTable, editSharedBankroll, resetSavedTables } from '../src/shared-bankroll.js';
import * as baccarat from '../src/session.js';
import * as holdem from '../src/holdem-session.js';
import * as blackjack from '../src/blackjack-session.js';
import { pendingBonus, spin } from '../src/switchyard-engine.js';

function memoryStorage(entries = []) {
  const values = new Map(entries);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function act(casino, game, change) {
  return updateTable(casino, game, tableView(casino, game).revision, change);
}

test('existing game balances merge once, with both game sessions preserved', () => {
  const b = baccarat.createSession();
  baccarat.editBankroll(b, 120000);
  baccarat.placeBet(b, 'player', 1000);
  baccarat.startRound(b);
  const h = holdem.createSession();
  holdem.editBankroll(h, 80000);
  holdem.placeBet(h, 'ante', 2500);
  const storage = memoryStorage([
    ['baccy.table.v1', JSON.stringify(b)],
    ['baccy.heads-up.v2', JSON.stringify(h)],
  ]);
  const casino = readCasino(storage);
  assert.equal(casino.bankroll, 199000);
  assert.deepEqual(tableView(casino, 'baccarat').state.round, b.round);
  assert.deepEqual(tableView(casino, 'holdem').state.bets, h.bets);
  act(casino, 'holdem', (state, held) => editSharedBankroll(state, 85000, held, holdem.editBankroll));
  storage.setItem(CASINO_STORAGE, JSON.stringify(casino));
  assert.equal(readCasino(storage).bankroll, 85000);
  assert.equal(tableView(readCasino(storage), 'holdem').bankroll, 85000);
  assert.equal(readCasino(memoryStorage()).bankroll, 100000);
});

test('debits, payouts, and the pending Hold’em Play reserve apply across both tables', () => {
  const casino = createCasino(undefined, undefined, 10000);
  act(casino, 'holdem', state => holdem.placeBet(state, 'ante', 1500));
  assert.equal(tableView(casino, 'baccarat').held, 9000);
  act(casino, 'holdem', state => { holdem.startHand(state); holdem.revealStage(state); });
  assert.equal(tableView(casino, 'baccarat').bankroll, 7000);
  assert.equal(tableView(casino, 'baccarat').held, 6000);
  assert.throws(() => act(casino, 'baccarat', state => baccarat.placeBet(state, 'player', 1100)), /Not enough chips/);
  assert.throws(() => act(casino, 'baccarat', (state, held) =>
    editSharedBankroll(state, 5900, held, baccarat.editBankroll)), /other table/);
  act(casino, 'baccarat', state => { baccarat.placeBet(state, 'player', 1000); baccarat.startRound(state); });
  assert.equal(tableView(casino, 'holdem').bankroll, 6000);
  act(casino, 'holdem', state => { holdem.decide(state, '4'); holdem.revealStage(state); });
  assert.equal(casino.bankroll, 0);
  act(casino, 'baccarat', state => {
    for (const card of state.round.order) baccarat.revealCard(state, baccarat.cardKey(card));
  });
  const result = tableView(casino, 'baccarat').state.result;
  assert.equal(casino.bankroll, result.returned);
  assert.equal(tableView(casino, 'baccarat').gameNet, result.net);
  assert.equal(tableView(casino, 'holdem').sessionNet, result.net);
  assert.equal(tableView(casino, 'holdem').bankroll, result.returned);
  assert.equal(tableView(casino, 'holdem').state.stage, 'flop');
  assert.equal(tableView(casino, 'holdem').state.history.length, 0);
});

test('undo cannot restore bets using chips reserved at the other table', () => {
  const casino = createCasino(undefined, undefined, 6000);
  act(casino, 'holdem', state => holdem.placeBet(state, 'ante', 1000));
  act(casino, 'holdem', holdem.clearBets);
  act(casino, 'baccarat', state => baccarat.placeBet(state, 'player', 100));
  assert.throws(() => act(casino, 'holdem', holdem.undoBet), /cannot cover/);
});

test('game totals and the combined session total come from saved results', () => {
  const casino = createCasino();
  casino.tables.baccarat.session.sessionNet = 900;
  casino.tables.holdem.session.net = -700;
  casino.tables.blackjack.session.net = 200;
  casino.tables.switchyard.session.net = -150;
  const storage = memoryStorage([[CASINO_STORAGE, JSON.stringify(casino)]]);
  const loaded = readCasino(storage);
  act(loaded, 'baccarat', (state, held) => editSharedBankroll(state, 40000, held, baccarat.editBankroll));
  act(loaded, 'blackjack', state => blackjack.placeBet(state, 'main', 100));
  for (const [game, net] of Object.entries({ baccarat: 900, holdem: -700, blackjack: 200, switchyard: -150 })) {
    const view = tableView(loaded, game);
    assert.equal(view.gameNet, net);
    assert.equal(view.sessionNet, 250);
  }
  const reset = resetSavedTables(storage);
  assert.equal(tableView(reset, 'blackjack').gameNet, 0);
  assert.equal(tableView(reset, 'blackjack').sessionNet, 0);
});

test('reset restores the single $1,000 balance and invalidates actions from older tabs', () => {
  const storage = memoryStorage([['unrelated', 'keep']]);
  const casino = createCasino();
  act(casino, 'holdem', state => holdem.placeBet(state, 'ante', 100));
  act(casino, 'switchyard', state => spin(state, 100, () => 0));
  const previous = tableView(casino, 'holdem').revision;
  storage.setItem(CASINO_STORAGE, JSON.stringify(casino));
  resetSavedTables(storage);
  const reset = readCasino(storage);
  for (const game of ['baccarat', 'holdem', 'blackjack']) {
    const view = tableView(reset, game);
    assert.equal(view.bankroll, 100000);
    assert.equal(view.state.phase, 'betting');
    assert.equal(view.state.round, null);
    assert.deepEqual(view.state.history, []);
    assert.ok(Object.values(view.state.bets).every(amount => amount === 0));
  }
  const slot = tableView(reset, 'switchyard');
  assert.equal(slot.revision, 2);
  assert.equal(slot.state.spins, 0);
  assert.equal(pendingBonus(slot.state).length, 0);
  assert.deepEqual(slot.state.history, []);
  assert.throws(() => updateTable(reset, 'holdem', previous, holdem.clearBets), /changed in another tab/);
  assert.equal(storage.getItem('unrelated'), 'keep');
});

test('a two-table save gains Blackjack without changing its bankroll, and all three reserve wagers', () => {
  const old = createCasino(undefined, undefined, 10000);
  old.version = 1;
  delete old.tables.blackjack;
  delete old.tables.switchyard;
  const storage = memoryStorage([[CASINO_STORAGE, JSON.stringify(old)]]);
  const casino = readCasino(storage);
  assert.equal(tableView(casino, 'blackjack').bankroll, 10000);
  act(casino, 'baccarat', state => baccarat.placeBet(state, 'player', 1000));
  act(casino, 'holdem', state => holdem.placeBet(state, 'ante', 1000));
  assert.equal(tableView(casino, 'blackjack').state.bankroll, 3000);
  act(casino, 'blackjack', state => blackjack.placeBet(state, 'main', 3000));
  assert.throws(() => act(casino, 'baccarat', state => baccarat.placeBet(state, 'player', 100)), /Not enough chips/);
  act(casino, 'blackjack', state => {
    const playerVsDealer = [8, 10, 9, 9];
    state.shoe = Array.from({ length: 60 }, () => ({ rank: 5, suit: 0 }));
    state.shoe.push(...playerVsDealer.reverse().map(rank => ({ rank, suit: 0 })));
    blackjack.startRound(state);
  });
  assert.equal(tableView(casino, 'holdem').bankroll, 7000);
  assert.equal(tableView(casino, 'baccarat').bankroll, 7000);
  act(casino, 'blackjack', state => blackjack.play(state, 'stand'));
  assert.equal(tableView(casino, 'holdem').bankroll, 10000);
});

test('a three-table save gains Switchyard and paid spins respect existing reservations', () => {
  const old = createCasino(undefined, undefined, 600);
  act(old, 'baccarat', state => baccarat.placeBet(state, 'player', 200));
  old.version = 2;
  delete old.tables.switchyard;
  const storage = memoryStorage([[CASINO_STORAGE, JSON.stringify(old)]]);
  const casino = readCasino(storage);
  assert.equal(casino.bankroll, 600);
  assert.equal(tableView(casino, 'switchyard').state.bankroll, 400);
  assert.throws(() => act(casino, 'switchyard', state => spin(state, 500, () => 0)), /available bankroll/);
  const tickets = [39, 39, 39, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].values();
  act(casino, 'switchyard', state => spin(state, 100, () => tickets.next().value));
  assert.equal(tableView(casino, 'blackjack').bankroll, 500);
  assert.equal(tableView(casino, 'baccarat').state.bets.player, 200);
  storage.setItem(CASINO_STORAGE, JSON.stringify(casino));
  const resumed = readCasino(storage);
  assert.equal(pendingBonus(tableView(resumed, 'switchyard').state).length, 3);
  assert.equal(tableView(resumed, 'holdem').held, 200);
});
