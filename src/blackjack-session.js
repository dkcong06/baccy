import { MAX_BANKROLL } from './session.js';
import {
  CUT_CARDS, DECKS, MAX_HANDS, blackjackValue, createBlackjackShoe, dealerHits, handTotal, inBetween, isNatural, settleHand,
} from './blackjack-engine.js';

const emptyBets = () => ({ main: 0, between: 0 });
const total = bets => bets.main + bets.between;
export const betTotal = state => total(state.bets);

export function createSession() {
  return {
    version: 1, bankroll: 100000, bets: emptyBets(), previousBets: emptyBets(), trail: [],
    shoe: [], shoeNumber: 0, round: null, phase: 'betting', history: [], net: 0, hands: 0,
  };
}

function setBets(state, bets) {
  if (state.phase !== 'betting') throw new Error('Finish this round before changing bets.');
  if (total(bets) > state.bankroll) throw new Error('The shared bankroll cannot cover these bets.');
  state.trail.push(state.bets);
  state.bets = bets;
}

export function placeBet(state, key, amount) {
  if (!['main', 'between'].includes(key) || !Number.isSafeInteger(amount) || amount < 100 || amount % 100) {
    throw new Error('Use whole-dollar chips.');
  }
  setBets(state, { ...state.bets, [key]: state.bets[key] + amount });
}

export function undoBet(state) {
  if (state.phase === 'betting' && state.trail.length) state.bets = state.trail.pop();
}
export const clearBets = state => setBets(state, emptyBets());
export function repeatBets(state) {
  if (!state.previousBets.main) throw new Error('Play a round first.');
  setBets(state, { ...state.previousBets });
}
export function doubleBets(state) {
  if (!betTotal(state)) throw new Error('Place a bet first.');
  setBets(state, { main: 2 * state.bets.main, between: 2 * state.bets.between });
}
export function editBankroll(state, amount) {
  if (state.phase === 'player') throw new Error('Finish the round before editing the bankroll.');
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_BANKROLL) throw new Error('Enter $0–$1,000,000 with at most two decimals.');
  if (state.phase === 'betting' && amount < betTotal(state)) throw new Error('Lower or clear your bets first.');
  state.bankroll = amount;
}

const newHand = (cards, stake, fromSplit = false, splitAces = false) =>
  ({ cards, stake, fromSplit, splitAces, status: 'playing', doubled: false });

function takeCard(state, cards) {
  const card = state.shoe.pop();
  if (!card) {
    finishRound(state, true);
    return false;
  }
  cards.push(card);
  return true;
}

function finishRound(state, voided = false) {
  const { round } = state;
  round.dealerVisible = true;
  if (!voided && !isNatural(round.dealer) &&
      round.hands.some(hand => hand.status === 'stood' && !isNatural(hand.cards, hand.fromSplit))) {
    while (dealerHits(round.dealer)) if (!takeCard(state, round.dealer)) return;
  }
  const entries = round.hands.map((hand, i) => ({
    label: `Hand ${i + 1}`, stake: hand.stake,
    ...(voided ? { outcome: 'Refunded', returned: hand.stake } : settleHand(hand, round.dealer)),
  }));
  if (state.bets.between) {
    const stake = state.bets.between;
    entries.push({
      label: 'In-Between', stake, outcome: voided ? 'Refunded' : round.side.label,
      returned: voided ? stake : stake * (1 + round.side.odds),
    });
  }
  const wagered = entries.reduce((sum, row) => sum + row.stake, 0);
  const returned = entries.reduce((sum, row) => sum + row.returned, 0);
  round.result = { entries, wagered, returned, net: returned - wagered, voided };
  state.bankroll += returned;
  state.net += round.result.net;
  state.history.push(round.result.net);
  state.history = state.history.slice(-40);
  state.phase = 'settled';
}

export function assertCanShuffle(state) {
  if (state.phase === 'player') throw new Error('Finish this round before shuffling.');
}

export const needsNewShoe = state => state.shoeSize === undefined || state.shoeSize === 52 * DECKS
  ? state.shoe.length <= CUT_CARDS : state.shoe.length < 4;

export function newShoe(state, shoe) {
  assertCanShuffle(state);
  state.shoe = shoe ?? createBlackjackShoe();
  state.shoeSize = state.shoe.length;
  state.shoeNumber++;
}

export function assertCanStartRound(state) {
  if (state.phase !== 'betting' || !state.bets.main) throw new Error('Place a main Blackjack bet first.');
  if (betTotal(state) > state.bankroll) throw new Error('The shared bankroll cannot cover these bets.');
}

export function startRound(state, shoe) {
  assertCanStartRound(state);
  if (needsNewShoe(state)) newShoe(state, shoe);
  const player = [state.shoe.pop(), state.shoe.pop()];
  const dealer = [state.shoe.pop(), state.shoe.pop()];
  state.bankroll -= betTotal(state);
  state.previousBets = { ...state.bets };
  state.round = {
    dealer, dealerVisible: false, active: 0, result: null,
    hands: [newHand(player, state.bets.main)],
    side: inBetween(player, dealer[0]),
  };
  state.trail = [];
  state.hands++;
  state.phase = 'player';
  if (isNatural(dealer) || isNatural(player)) {
    state.round.hands[0].status = 'stood';
    finishRound(state);
  }
}

function canSplit(state, hand) {
  const [first, second] = hand.cards;
  return hand.cards.length === 2 && state.round.hands.length < MAX_HANDS &&
    blackjackValue(first) === blackjackValue(second);
}

export function actions(state, { ignoreFunds = false } = {}) {
  if (state.phase !== 'player') return [];
  const hand = state.round.hands[state.round.active];
  const twoCards = hand.cards.length === 2;
  const canFund = ignoreFunds || state.bankroll >= hand.stake;
  const options = hand.splitAces ? ['stand'] : ['hit', 'stand'];
  if (twoCards && !hand.splitAces && canFund) options.push('double');
  if (canFund && canSplit(state, hand)) options.push('split');
  if (twoCards && !hand.fromSplit) options.push('surrender');
  return options;
}

function prepareHand(state) {
  const hand = state.round.hands[state.round.active];
  if (hand.cards.length === 1 && !takeCard(state, hand.cards)) return false;
  if (handTotal(hand.cards).total === 21 || (hand.splitAces && !canSplit(state, hand))) {
    hand.status = 'stood';
    return false;
  }
  return true;
}

function advance(state) {
  const round = state.round;
  while (state.phase === 'player' && ++round.active < round.hands.length) {
    if (prepareHand(state)) return;
  }
  if (state.phase === 'player') finishRound(state);
}

export function play(state, action) {
  if (!actions(state).includes(action)) throw new Error('That action is unavailable for this hand.');
  const round = state.round;
  const hand = round.hands[round.active];
  if (action === 'split') {
    state.bankroll -= hand.stake;
    const [a, b] = hand.cards;
    const aces = a.rank === 1;
    round.hands.splice(round.active, 1,
      newHand([a], hand.stake, true, aces), newHand([b], hand.stake, true, aces));
    if (!prepareHand(state) && state.phase === 'player') advance(state);
    return;
  }
  if (action === 'surrender') hand.status = 'surrendered';
  if (action === 'stand') hand.status = 'stood';
  if (action === 'hit' || action === 'double') {
    if (action === 'double') {
      state.bankroll -= hand.stake;
      hand.stake *= 2;
      hand.doubled = true;
    }
    if (!takeCard(state, hand.cards)) return;
    const { total: points } = handTotal(hand.cards);
    if (points > 21) hand.status = 'bust';
    else if (points === 21 || hand.doubled) hand.status = 'stood';
  }
  if (hand.status !== 'playing') advance(state);
}

export function nextRound(state) {
  if (state.phase !== 'settled') return;
  state.phase = 'betting';
  state.bets = emptyBets();
  state.round = null;
}
