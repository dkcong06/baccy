import { BACCARAT_DECKS, BETS, createShoe, dealRound, settle } from './engine.js';

export const MAX_BANKROLL = 100000000;
const CUT_CARDS = 52;
export const emptyBets = () => Object.fromEntries(BETS.map(key => [key, 0]));
export const betTotal = state => Object.values(state.bets).reduce((a, b) => a + b, 0);
export function createSession() {
  return { version: 1, bankroll: 100000, bets: emptyBets(), previousBets: emptyBets(), trail: [], shoe: [], shoeNumber: 0,
    phase: 'betting', round: null, revealed: [], history: [], roundNumber: 0, sessionNet: 0, result: null };
}
export function placeBet(state, key, amount) {
  if (state.phase !== 'betting') throw new Error('Finish this hand before changing bets.');
  if (!BETS.includes(key) || !Number.isSafeInteger(amount) || amount <= 0 || amount % 100 !== 0) throw new Error('Use whole-dollar chips.');
  if (betTotal(state) + amount > state.bankroll) throw new Error('Not enough chips. Lower your bet or edit your bankroll.');
  state.bets[key] += amount;
  state.trail.push({ key, amount });
}
export function clearBets(state) {
  if (state.phase !== 'betting') return;
  state.bets = emptyBets(); state.trail = [];
}
export function undoBet(state) {
  if (state.phase !== 'betting') return;
  const last = state.trail.pop();
  if (last) state.bets[last.key] -= last.amount;
}
export function repeatBets(state) {
  if (state.phase !== 'betting') return;
  const amount = Object.values(state.previousBets).reduce((a, b) => a + b, 0);
  if (!amount) throw new Error('Play a hand first to repeat its bets.');
  if (amount > state.bankroll) throw new Error('Your bankroll cannot cover the previous bets.');
  state.bets = { ...state.previousBets };
  state.trail = BETS.filter(key => state.bets[key]).map(key => ({ key, amount: state.bets[key] }));
}
export function doubleBets(state) {
  if (state.phase !== 'betting') return;
  const amount = betTotal(state);
  if (!amount) throw new Error('Place a bet first.');
  if (amount * 2 > state.bankroll) throw new Error('Your bankroll cannot cover double the bets.');
  for (const key of BETS) if (state.bets[key]) placeBet(state, key, state.bets[key]);
}
export function editBankroll(state, amount) {
  if (state.phase === 'revealing') throw new Error('Finish revealing this hand before editing your bankroll.');
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_BANKROLL) throw new Error('Enter an amount from $0 to $1,000,000, with up to two decimals.');
  if (state.phase === 'betting' && amount < betTotal(state)) throw new Error('Clear or lower your bets before reducing your bankroll below them.');
  state.bankroll = amount;
}
export const needsNewShoe = state => state.shoeSize === undefined || state.shoeSize === 52 * BACCARAT_DECKS
  ? state.shoe.length <= CUT_CARDS : state.shoe.length < 6;

export function assertCanStartRound(state) {
  if (state.phase !== 'betting') throw new Error('Finish the current hand first.');
  const wagered = betTotal(state);
  if (!wagered || wagered > state.bankroll) throw new Error('Place a bet within your bankroll first.');
  return wagered;
}

export function startRound(state, shoe) {
  const wagered = assertCanStartRound(state);
  if (needsNewShoe(state)) {
    state.shoe = shoe ?? createShoe();
    state.shoeSize = state.shoe.length;
    state.shoeNumber++;
  }
  state.round = dealRound(state.shoe);
  state.bankroll -= wagered;
  state.previousBets = { ...state.bets };
  state.revealed = []; state.result = null; state.phase = 'revealing'; state.roundNumber++;
}
export const cardKey = ({ side, index }) => `${side}-${index}`;
export function availableCards(state) {
  if (!state.round) return [];
  const order = state.round.order;
  const initialDone = order.slice(0, 4).every(card => state.revealed.includes(cardKey(card)));
  if (!initialDone) return order.slice(0, 4);
  const fifth = order[4];
  if (fifth && !state.revealed.includes(cardKey(fifth))) return order.slice(0, 5);
  return order;
}
export function revealCard(state, key) {
  if (state.phase !== 'revealing' || state.revealed.includes(key)) return false;
  if (!availableCards(state).some(card => cardKey(card) === key)) return false;
  state.revealed.push(key);
  if (state.revealed.length === state.round.order.length) {
    state.result = settle(state.bets, state.round);
    state.bankroll += state.result.returned;
    state.sessionNet += state.result.net;
    state.phase = 'settled';
    state.history.push({ winner: state.round.winner, player: state.round.playerTotal, banker: state.round.bankerTotal, net: state.result.net });
    state.history = state.history.slice(-120);
  }
  return true;
}
export function nextRound(state) {
  if (state.phase !== 'settled') return;
  state.phase = 'betting'; state.bets = emptyBets(); state.trail = []; state.round = null; state.revealed = []; state.result = null;
}
export function assertCanShuffle(state) {
  if (state.phase === 'revealing') throw new Error('Finish this hand before shuffling.');
}

export function newShoe(state, shoe) {
  assertCanShuffle(state);
  state.shoe = shoe ?? createShoe(); state.shoeSize = state.shoe.length; state.shoeNumber++; state.history = [];
}
