import { randomIndex } from './engine.js';

export const HAND_NAMES = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
// Profit per dollar wagered.
export const TRIPS = { 3: 3, 4: 4, 5: 7, 6: 8, 7: 30, 8: 40, 9: 100 };
export const ODDS = { 4: 1, 5: 1.5, 6: 3, 7: 10, 8: 50, 9: 500 };
export const BAD_BEAT = { 4: 5, 5: 8, 6: 10, 7: 50, 8: 500 };
export const SIDE_BETS = ['trips', 'flop'];
export const LABELS = { ante: 'Ante', odds: 'Odds', play: 'Play', trips: 'Trips Plus', flop: 'Flop Draw', pocket: 'Pocket Bonus' };
export const FLOP_DRAW = {
  madeStraightFlush: { label: 'Made straight flush, including royals', odds: 400, frequency: '1 in 64,974' },
  openStraightFlush: { label: 'Open-ended straight flush draw', odds: 100, frequency: '1 in 1,540' },
  gutshotFlush: { label: 'Gutshot straight flush draw', odds: 60, frequency: '1 in 447' },
  madeStraight: { label: 'Made straight', odds: 10, frequency: '1 in 270.7' },
  openStraight: { label: 'Open-ended straight draw', odds: 7, frequency: '1 in 30.7' },
  gutshot: { label: 'Gutshot straight draw', odds: 4, frequency: '1 in 10.3' },
  loss: { label: 'Anything else', odds: -1, frequency: '86.35%' },
};
export const POCKET = { aces: 30, suited: 20, offsuit: 10, pair: 5 };
// With the ace at bit zero, the wheel and eight middle straights are contiguous.
const straightMasks = [...Array.from({ length: 9 }, (_, start) => 0b11111 << start), 0b1111000000001];
export const HOLDEM_DEAL_CARDS = 12;

export function createDeck(random = randomIndex) {
  const cards = [];
  for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) cards.push({ rank, suit, id: `${suit}-${rank}` });
  for (let i = 51; i > 0; i--) { const j = random(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
export function dealHoldem(deck = createDeck()) {
  if (deck.length < HOLDEM_DEAL_CARDS) throw new Error(`A complete deal requires at least ${HOLDEM_DEAL_CARDS} cards.`);
  const player = [deck.pop(), deck.pop()];
  const dealer = [deck.pop(), deck.pop()];
  deck.pop(); // Burn before the flop, turn, and river.
  const board = [deck.pop(), deck.pop(), deck.pop()];
  deck.pop(); board.push(deck.pop()); deck.pop(); board.push(deck.pop());
  return { player, dealer, board };
}
export function compareHands(a, b) {
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const difference = (a.score[i] || 0) - (b.score[i] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}
export function evaluateFive(cards) {
  if (cards.length !== 5) throw new Error('Five cards required.');
  const ranks = cards.map(c => c.rank === 1 ? 14 : c.rank).sort((a, b) => b - a);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) || 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(c => c.suit === cards[0].suit);
  const unique = [...counts.keys()];
  const straight = unique.length === 5 ? ranks[0] - ranks[4] === 4 ? ranks[0] : ranks.join(',') === '14,5,4,3,2' ? 5 : 0 : 0;
  let score;
  if (flush && straight) score = [straight === 14 ? 9 : 8, straight];
  else if (groups[0][1] >= 4) score = [7, groups[0][0], groups[1]?.[0] ?? groups[0][0]];
  else if (groups[0][1] === 3 && groups[1][1] === 2) score = [6, groups[0][0], groups[1][0]];
  else if (flush) score = [5, ...ranks];
  else if (straight) score = [4, straight];
  else if (groups[0][1] === 3) score = [3, ...groups.map(g => g[0])];
  else if (groups[0][1] === 2 && groups[1][1] === 2) score = [2, ...groups.map(g => g[0])];
  else if (groups[0][1] === 2) score = [1, ...groups.map(g => g[0])];
  else score = [0, ...ranks];
  return { category: score[0], name: HAND_NAMES[score[0]], score, cards };
}
export function evaluateBest(cards) {
  if (cards.length < 5 || cards.length > 7) throw new Error('Use five to seven cards.');
  let best = null;
  for (let a = 0; a < cards.length - 4; a++) for (let b = a + 1; b < cards.length - 3; b++)
    for (let c = b + 1; c < cards.length - 2; c++) for (let d = c + 1; d < cards.length - 1; d++)
      for (let e = d + 1; e < cards.length; e++) {
        const hand = evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
        if (!best || compareHands(hand, best) > 0) best = hand;
      }
  return best;
}
// Keep the original paytable for Pocket Bonus wagers already dealt in older saves.
export function pocketBonus(player) {
  const [a, b] = player.map(c => c.rank === 1 ? 14 : c.rank).sort((x, y) => y - x);
  const suited = player[0].suit === player[1].suit;
  if (a === 14 && b === 14) return POCKET.aces;
  if (a === 14 && b >= 11 && b <= 13) return suited ? POCKET.suited : POCKET.offsuit;
  if (a === b) return POCKET.pair;
  return -1;
}

function straightDraw(rankMask) {
  let outs = 0;
  for (const straight of straightMasks) {
    const missing = straight & ~rankMask;
    if (!missing) return 3; // Made straight.
    if ((missing & (missing - 1)) === 0) outs |= missing;
  }
  if (outs & (outs - 1)) return 2;
  return outs ? 1 : 0;
}

export function flopDraw(cards) {
  if (cards.length !== 5) throw new Error('Use two hole cards and three flop cards.');
  const suits = [0, 0, 0, 0];
  for (const { rank, suit } of cards) suits[suit] |= 1 << (rank - 1);
  const suited = Math.max(...suits.map(straightDraw));
  if (suited === 3) return { odds: FLOP_DRAW.madeStraightFlush.odds, detail: 'Made straight flush' };
  if (suited === 2) return { odds: FLOP_DRAW.openStraightFlush.odds, detail: FLOP_DRAW.openStraightFlush.label };
  if (suited === 1) return { odds: FLOP_DRAW.gutshotFlush.odds, detail: FLOP_DRAW.gutshotFlush.label };
  const straight = straightDraw(suits[0] | suits[1] | suits[2] | suits[3]);
  if (straight === 3) return { odds: FLOP_DRAW.madeStraight.odds, detail: FLOP_DRAW.madeStraight.label };
  if (straight === 2) return { odds: FLOP_DRAW.openStraight.odds, detail: FLOP_DRAW.openStraight.label };
  if (straight === 1) return { odds: FLOP_DRAW.gutshot.odds, detail: FLOP_DRAW.gutshot.label };
  return { odds: FLOP_DRAW.loss.odds, detail: 'No qualifying draw or straight' };
}

function payoutEntry(key, stake, odds, detail) {
  if (!Number.isSafeInteger(stake) || stake < 0 || stake % 100) throw new Error('Invalid whole-dollar stake.');
  const returned = Math.round(stake * (odds + 1));
  return { key, stake, returned, net: returned - stake, odds, detail };
}

export function settleFlop(stake, round) {
  if (!stake) return null;
  const { odds, detail } = flopDraw([...round.player, ...round.board.slice(0, 3)]);
  return payoutEntry('flop', stake, odds, detail);
}

export function settleHoldem(bets, round, { folded = false, flopResult = null } = {}) {
  const player = evaluateBest([...round.player, ...round.board]);
  const dealer = evaluateBest([...round.dealer, ...round.board]);
  const board = evaluateFive(round.board);
  const comparison = compareHands(player, dealer);
  const qualifies = dealer.category >= 1;
  const entries = [];
  function add(key, odds, detail) {
    if (bets[key]) entries.push(payoutEntry(key, bets[key], odds, detail));
  }
  add('ante', folded ? -1 : !qualifies ? 0 : comparison, folded ? 'Folded' : !qualifies ? 'Dealer does not qualify · push' : comparison === 0 ? 'Equal hands · push' : 'Hand comparison');
  add('play', folded ? -1 : comparison, 'Hand comparison');
  // Bad Beat is built into Odds and pays only for the player's losing hand.
  add('odds', folded ? -1 : comparison === 0 ? 0 : comparison < 0 ? BAD_BEAT[player.category] ?? -1 : ODDS[player.category] ?? 0,
    folded ? 'Folded' : comparison === 0 ? 'Equal hands · push' : comparison < 0 ? `${player.name} beaten · ${player.category >= 4 ? 'Bad Beat award' : 'Odds lost'}` : player.category < 4 ? 'Win below a straight · push' : 'Winning-hand paytable');
  add('trips', TRIPS[player.category] ?? -1, player.name);
  if (bets.pocket) add('pocket', pocketBonus(round.player), 'Original two pocket cards');
  if (flopResult) entries.push(flopResult);
  const wagered = entries.reduce((sum, e) => sum + e.stake, 0);
  const returned = entries.reduce((sum, e) => sum + e.returned, 0);
  return { player, dealer, board, comparison, qualifies, folded, entries, wagered, returned, net: returned - wagered,
    winner: folded ? 'fold' : comparison > 0 ? 'player' : comparison < 0 ? 'dealer' : 'tie' };
}
