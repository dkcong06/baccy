import { createShoe } from './engine.js';

export const DECKS = 6;
export const CUT_CARDS = 52;
export const MAX_HANDS = 4;
export const IN_BETWEEN = [
  ['Three-card match', 30],
  ['One-card spread', 10],
  ['Two-card spread', 6],
  ['Three-card spread', 4],
  ['Any other in-between', 1],
];

export const createBlackjackShoe = random => createShoe(random, DECKS);
export const blackjackValue = card => Math.min(card.rank, 10);

export function handTotal(cards) {
  const hard = cards.reduce((sum, card) => sum + blackjackValue(card), 0);
  const soft = hard <= 11 && cards.some(card => card.rank === 1);
  return { total: hard + (soft ? 10 : 0), soft };
}

export const isNatural = (cards, fromSplit = false) =>
  !fromSplit && cards.length === 2 && handTotal(cards).total === 21;
export const dealerHits = cards => handTotal(cards).total < 17;

const sideRank = card => card.rank === 1 ? 14 : card.rank;
export function inBetween(player, upcard) {
  const [a, b] = player.map(sideRank);
  const up = sideRank(upcard);
  if (a === b && up === a) return { label: IN_BETWEEN[0][0], odds: IN_BETWEEN[0][1] };
  const [low, high] = [Math.min(a, b), Math.max(a, b)];
  if (up <= low || up >= high) return { label: 'Outside the spread', odds: -1 };
  const [label, odds] = IN_BETWEEN[Math.min(high - low - 1, 4)];
  return { label, odds };
}

export function settleHand(hand, dealer) {
  if (hand.status === 'surrendered') return { outcome: 'Surrender', returned: hand.stake / 2 };
  const playerTotal = handTotal(hand.cards).total;
  if (playerTotal > 21) return { outcome: 'Bust', returned: 0 };
  const playerNatural = isNatural(hand.cards, hand.fromSplit);
  const dealerNatural = isNatural(dealer);
  if (dealerNatural) {
    return playerNatural ? { outcome: 'Push', returned: hand.stake } : { outcome: 'Dealer blackjack', returned: 0 };
  }
  if (playerNatural) return { outcome: 'Blackjack', returned: hand.stake * 2.5 };
  const dealerTotal = handTotal(dealer).total;
  if (dealerTotal > 21 || playerTotal > dealerTotal) return { outcome: 'Win', returned: hand.stake * 2 };
  if (playerTotal === dealerTotal) return { outcome: 'Push', returned: hand.stake };
  return { outcome: 'Lose', returned: 0 };
}
