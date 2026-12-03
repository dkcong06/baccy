import { betTotal as baccaratTotal, createSession as createBaccarat, MAX_BANKROLL } from './session.js';
import { betTotal as holdemTotal, createSession as createHoldem, migrateUltimateSession, restoreHoldemBets } from './holdem-session.js';
import { betTotal as blackjackTotal, createSession as createBlackjack } from './blackjack-session.js';
import { createSession as createSwitchyard } from './switchyard-engine.js';

export const CASINO_STORAGE = 'baccy.casino.v1';
const BACCARAT_STORAGE = 'baccy.table.v1';
const HOLDEM_STORAGE = 'baccy.heads-up.v2';
const GAMES = ['baccarat', 'holdem', 'blackjack', 'switchyard'];
const SAVE_VERSION = 3;

const validBalance = amount => Number.isSafeInteger(amount) && amount >= 0;
const withoutBankroll = ({ bankroll, ...session }) => session;
const newTable = session => ({ revision: 0, session: withoutBankroll(session) });
const gameNet = (game, session) => (game === 'baccarat' ? session.sessionNet : session.net) ?? 0;

export function createCasino(baccarat = createBaccarat(), holdem = createHoldem(), bankroll = 100000) {
  return {
    version: SAVE_VERSION, bankroll,
    tables: {
      baccarat: newTable(baccarat),
      holdem: newTable(holdem),
      blackjack: newTable(createBlackjack()),
      switchyard: newTable(createSwitchyard()),
    },
  };
}

function readLegacy(storage, key, version) {
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (saved?.version === version && validBalance(saved.bankroll) &&
        saved.bets && Array.isArray(saved.history) && Array.isArray(saved.revealed) &&
        Array.isArray(saved.trail) && (version !== 1 || Array.isArray(saved.shoe))) return saved;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return undefined;
}

export function readCasino(storage) {
  const raw = storage.getItem(CASINO_STORAGE);
  if (raw !== null) {
    const casino = JSON.parse(raw);
    if (![1, 2, SAVE_VERSION].includes(casino?.version) || !validBalance(casino.bankroll) ||
        !casino.tables?.baccarat?.session || !casino.tables?.holdem?.session) {
      throw new Error('The saved bankroll could not be loaded.');
    }
    if (casino.version === 1) casino.tables.blackjack ??= newTable(createBlackjack());
    if (!casino.tables.blackjack?.session) throw new Error('The saved Blackjack session could not be loaded.');
    if (casino.version < SAVE_VERSION) casino.tables.switchyard ??= newTable(createSwitchyard());
    if (!casino.tables.switchyard?.session) throw new Error('The saved Switchyard session could not be loaded.');
    delete casino.tables.baccarat.session.shoeEntry;
    delete casino.tables.blackjack.session.shoeEntry;
    delete casino.tables.blackjack.session.queuedShuffle;
    delete casino.tables.holdem.session.queuedShuffle;
    restoreHoldemBets(casino.tables.holdem.session);
    casino.version = SAVE_VERSION;
    return casino;
  }
  const baccarat = readLegacy(storage, BACCARAT_STORAGE, 1);
  let holdem = readLegacy(storage, HOLDEM_STORAGE, 2);
  if (!holdem) {
    try {
      holdem = migrateUltimateSession(JSON.parse(storage.getItem('baccy.holdem.v1')));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  const bankroll = (baccarat?.bankroll ?? 0) + (holdem?.bankroll ?? 0);
  if (!validBalance(bankroll)) throw new Error('The saved bankrolls could not be combined.');
  return createCasino(baccarat, holdem ? restoreHoldemBets(holdem) : undefined, baccarat || holdem ? bankroll : 100000);
}

function reserved(game, state) {
  if (game === 'switchyard') return 0;
  if (game === 'baccarat') return state.phase === 'betting' ? baccaratTotal(state) : 0;
  if (game === 'blackjack') return state.phase === 'betting' ? blackjackTotal(state) : 0;
  return state.phase === 'betting' ? holdemTotal(state) : 0;
}

export function tableView(casino, game) {
  const { revision, session } = casino.tables[game];
  const held = GAMES.reduce((sum, name) => name === game ? sum : sum + reserved(name, casino.tables[name].session), 0);
  return {
    revision, bankroll: casino.bankroll, held,
    gameNet: gameNet(game, session),
    sessionNet: GAMES.reduce((sum, name) => sum + gameNet(name, casino.tables[name].session), 0),
    state: { ...session, bankroll: casino.bankroll - held },
  };
}

export function updateTable(casino, game, revision, change) {
  const view = tableView(casino, game);
  if (view.revision !== revision) throw new Error('This table changed in another tab. Try again.');
  const previous = view.state.bankroll;
  const previousHold = reserved(game, view.state);
  function commit() {
    const nextHold = reserved(game, view.state);
    if (nextHold > previousHold && nextHold > view.state.bankroll) {
      throw new Error('The shared bankroll cannot cover these bets. Reduce the bets at one of the tables.');
    }
    const bankroll = casino.bankroll + (view.state.bankroll - previous);
    if (!validBalance(bankroll)) throw new Error('The shared bankroll would be out of range.');
    casino.bankroll = bankroll;
    casino.tables[game] = { revision: revision + 1, session: withoutBankroll(view.state) };
    return casino;
  }
  const pending = change(view.state, view.held);
  return pending instanceof Promise ? pending.then(commit) : commit();
}

export function editSharedBankroll(state, amount, held, editTable) {
  if (!validBalance(amount) || amount > MAX_BANKROLL) {
    throw new Error('Enter $0–$1,000,000 with at most two decimals.');
  }
  if (amount < held) throw new Error('Lower bets or finish hands at the other tables first.');
  editTable(state, amount - held);
}

export function addSharedBankroll(state, amount, held) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter a positive amount to add.');
  if (state.bankroll + held + amount > MAX_BANKROLL) throw new Error('The shared bankroll can hold up to $1,000,000.');
  state.bankroll += amount;
}

export function resetSavedTables(storage) {
  const previous = readCasino(storage);
  const fresh = createCasino();
  for (const game of GAMES) fresh.tables[game].revision = previous.tables[game].revision + 1;
  storage.setItem(CASINO_STORAGE, JSON.stringify(fresh));
  return fresh;
}

function lockBankroll(action) {
  if (!navigator.locks) throw new Error('Open the local game in a browser that supports shared bankroll updates.');
  return navigator.locks.request(CASINO_STORAGE, action);
}

export function connectTable(game, onUpdate) {
  let revision;
  function publish(casino, external = false) {
    const view = tableView(casino, game);
    const tableChanged = view.revision !== revision;
    revision = view.revision;
    onUpdate(view, external && tableChanged);
  }
  function refresh() { publish(readCasino(localStorage), true); }
  function refreshSafely() {
    try { refresh(); } catch { /* Keep the last displayed table if storage is unavailable. */ }
  }
  window.addEventListener('storage', event => {
    if (event.key === CASINO_STORAGE || event.key === null) refreshSafely();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) refreshSafely(); });
  return {
    refresh,
    async change(change) {
      const expected = revision;
      return lockBankroll(async () => {
        const casino = readCasino(localStorage);
        if (casino.tables[game].revision !== expected) {
          publish(casino, true);
          throw new Error('This table changed in another tab. Try again.');
        }
        await updateTable(casino, game, expected, change);
        localStorage.setItem(CASINO_STORAGE, JSON.stringify(casino));
        publish(casino);
      });
    },
    async reset() {
      return lockBankroll(() => publish(resetSavedTables(localStorage)));
    },
  };
}
