import { MAX_BANKROLL } from './session.js';
import { dealHoldem, settleFlop, settleHoldem, SIDE_BETS } from './holdem-engine.js';

export const emptyBets = () => ({ ante: 0, odds: 0, play: 0, trips: 0, flop: 0 });
export const betTotal = s => Object.values(s.bets).reduce((sum, n) => sum + n, 0);
const PLAY_MULTIPLIERS = { preflop: [4, 3], flop: [2], river: [1] };
export const playMultipliers = s => PLAY_MULTIPLIERS[s.stage] ?? [];
export const isActive = s => !['betting', 'settled'].includes(s.phase);
export function createSession() {
  return { version: 2, bankroll: 100000, phase: 'betting', bets: emptyBets(), previousBets: emptyBets(), trail: [],
    round: null, revealed: [], stage: 'preflop', folded: false, flopResult: null, result: null, history: [], hands: 0, net: 0 };
}
export function restoreHoldemBets(s) {
  function openingBets({ pocket, ...bets }) {
    return { flop: 0, ...bets };
  }
  s.bets = s.phase === 'betting' ? openingBets(s.bets) : { flop: 0, ...s.bets };
  s.previousBets = openingBets(s.previousBets);
  s.trail = s.trail.map(openingBets);
  return s;
}
// Preserve the old save and credit unresolved wagers to the new balance.
export function migrateUltimateSession(old) {
  if (old?.version !== 1 || !Number.isSafeInteger(old.bankroll) || old.bankroll < 0) return null;
  const stakes = ['revealing', 'decision'].includes(old.phase) ? Object.values(old.bets ?? {}) : [];
  if (!stakes.every(stake => Number.isSafeInteger(stake) && stake >= 0)) return null;
  const bankroll = stakes.reduce((total, stake) => total + stake, old.bankroll);
  return Number.isSafeInteger(bankroll) ? { ...createSession(), bankroll } : null;
}
export function placeBet(s, key, amount) {
  if (s.phase !== 'betting') throw new Error('Bets are locked for this hand.');
  if (!['ante', 'odds', ...SIDE_BETS].includes(key)) throw new Error('Unknown bet.');
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % 100) throw new Error('Use whole-dollar chips.');
  const prior = { ...s.bets }, next = { ...s.bets };
  if (key === 'ante' || key === 'odds') { next.ante += amount; next.odds += amount; }
  else next[key] += amount;
  if (betTotal({ bets: next }) > s.bankroll) throw new Error('Not enough chips for these bets.');
  s.trail.push(prior); s.bets = next;
}
export function undoBet(s) { if (s.phase === 'betting' && s.trail.length) s.bets = s.trail.pop(); }
export function clearBets(s) { if (s.phase === 'betting') { s.trail.push({ ...s.bets }); s.bets = emptyBets(); } }
export function repeatBets(s) {
  if (s.phase !== 'betting') return;
  const next = { ...s.previousBets, play: 0 };
  if (!next.ante) throw new Error('Play a hand first.');
  if (betTotal({ bets: next }) > s.bankroll) throw new Error('Not enough chips to repeat these bets.');
  s.trail.push({ ...s.bets }); s.bets = next;
}
export function doubleBets(s) {
  if (s.phase !== 'betting' || !s.bets.ante) throw new Error('Place an Ante first.');
  const next = Object.fromEntries(Object.entries(s.bets).map(([key, amount]) => [key, amount * 2]));
  if (betTotal({ bets: next }) > s.bankroll) throw new Error('Not enough chips to double these bets.');
  s.trail.push({ ...s.bets }); s.bets = next;
}
export function editBankroll(s, amount) {
  if (isActive(s)) throw new Error('Finish this hand first.');
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_BANKROLL) throw new Error('Enter $0–$1,000,000 with at most two decimals.');
  if (s.phase === 'betting' && amount < betTotal(s)) throw new Error('Lower or clear your bets first.');
  s.bankroll = amount;
}
export function assertCanStartHand(s) {
  if (s.phase !== 'betting' || !s.bets.ante || s.bets.ante !== s.bets.odds || s.bets.play) throw new Error('Place equal Ante and Odds bets first.');
  if (betTotal(s) > s.bankroll) throw new Error('Not enough chips for these bets.');
}
export function startHand(s, round = null, deck) {
  assertCanStartHand(s);
  const dealt = round ?? dealHoldem(deck);
  s.bankroll -= betTotal(s); s.previousBets = { ...s.bets }; s.round = dealt; s.hands++;
  s.stage = 'preflop'; s.phase = 'revealing'; s.revealed = []; s.folded = false; s.flopResult = null; s.result = null; s.trail = [];
}
export function availableKeys(s) {
  if (!s.round) return [];
  const keys = ['player-0', 'player-1'];
  if (s.stage !== 'preflop') keys.push('board-0', 'board-1', 'board-2');
  if (['river', 'showdown'].includes(s.stage)) keys.push('board-3', 'board-4');
  if (s.stage === 'showdown') keys.push('dealer-0', 'dealer-1');
  return keys;
}
export function revealCard(s, key) {
  if (s.phase !== 'revealing' || !availableKeys(s).includes(key) || s.revealed.includes(key)) return false;
  s.revealed.push(key);
  if (availableKeys(s).every(k => s.revealed.includes(k))) {
    if (s.stage === 'flop' && s.bets.flop && !s.flopResult) {
      s.flopResult = settleFlop(s.bets.flop, s.round);
      s.bankroll += s.flopResult.returned;
      s.net += s.flopResult.net;
    }
    if (s.stage === 'showdown') {
      s.result = settleHoldem(s.bets, s.round, { folded: s.folded, flopResult: s.flopResult });
      // The hand result includes Flop Draw so its history records the full hand.
      s.bankroll += s.result.returned - (s.flopResult?.returned ?? 0);
      s.net += s.result.net - (s.flopResult?.net ?? 0);
      s.phase = 'settled';
      s.history.push({ winner: s.result.winner, net: s.result.net, hand: s.result.player.name }); s.history = s.history.slice(-40);
    } else s.phase = 'decision';
  }
  return true;
}
export function revealStage(s) { for (const key of availableKeys(s)) revealCard(s, key); }
export function decide(s, action) {
  if (s.phase !== 'decision') throw new Error('Reveal the available cards first.');
  if (s.bets.play) {
    if (action !== 'continue') throw new Error('Your Play wager is already locked.');
  } else if (action === 'fold') {
    if (s.stage !== 'river') throw new Error('Folding is available after the river.');
    s.folded = true;
  } else if (action === 'check') {
    if (!['preflop', 'flop'].includes(s.stage)) throw new Error('Bet 1× or fold after the river.');
  } else {
    const multiplier = Number(action);
    if (!playMultipliers(s).includes(multiplier)) throw new Error('That Play multiplier is not available at this stage.');
    const stake = s.bets.ante * multiplier;
    if (stake > s.bankroll) throw new Error('Not enough chips for this Play bet.');
    s.bets.play = stake; s.bankroll -= stake;
  }
  s.stage = s.stage === 'preflop' ? 'flop' : s.stage === 'flop' ? 'river' : 'showdown';
  s.phase = 'revealing';
}
export function nextHand(s) {
  if (s.phase !== 'settled') return;
  s.phase = 'betting'; s.round = null; s.result = null; s.flopResult = null; s.bets = emptyBets(); s.trail = []; s.revealed = []; s.stage = 'preflop'; s.folded = false;
}

