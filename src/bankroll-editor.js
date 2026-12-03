import { addSharedBankroll, editSharedBankroll } from './shared-bankroll.js';

export function bindBankrollEditor(table, { getBalance, canAdd, suggestedAmount, editBankroll, toast }) {
  const button = document.querySelector('#bankroll-button');
  const dialog = document.querySelector('#bankroll-dialog');
  const form = document.querySelector('#bankroll-form');
  const title = dialog.querySelector('h2');
  const detail = dialog.querySelector('h2 + p');
  const label = form.querySelector('label');
  const input = document.querySelector('#bankroll-input');
  const errorMessage = document.querySelector('#bankroll-error');
  const submit = form.querySelector('button[type="submit"]');
  const editDetail = detail.textContent;
  let inHand = false;
  let adding;
  let saving = false;

  button.addEventListener('click', () => {
    if (saving) return;
    adding = inHand;
    title.textContent = adding ? 'Add chips' : 'Set your bankroll';
    detail.textContent = adding ? 'Add play money to the shared bankroll and return to your hand.' : editDetail;
    label.textContent = adding ? 'Amount to add in dollars' : 'Bankroll in dollars';
    input.min = adding ? '0.01' : '0';
    const amount = adding ? suggestedAmount() : getBalance();
    input.value = adding && !amount ? '' : (amount / 100).toFixed(2);
    submit.textContent = adding ? 'Add chips' : 'Save bankroll';
    errorMessage.textContent = '';
    dialog.showModal();
    input.select();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    if (!/^\d+(\.\d{1,2})?$/.test(input.value)) {
      errorMessage.textContent = 'Use at most two decimals.';
      return;
    }
    const amount = Math.round(Number(input.value) * 100);
    const addChips = adding;
    saving = submit.disabled = true;
    try {
      await table.change((next, held) => {
        if (addChips) {
          if (!canAdd(next)) throw new Error('Add chips during a hand decision.');
          addSharedBankroll(next, amount, held);
        } else {
          editSharedBankroll(next, amount, held, editBankroll);
        }
      });
      dialog.close();
      toast(addChips ? 'Chips added to the shared bankroll.' : 'Shared bankroll updated.');
    } catch (error) {
      errorMessage.textContent = error.message;
    } finally {
      saving = submit.disabled = false;
    }
  });

  return (state, busy) => {
    inHand = state.phase !== 'betting' && state.phase !== 'settled';
    button.textContent = inHand ? 'Add chips' : 'Edit';
    button.setAttribute('aria-label', inHand ? 'Add chips to bankroll' : 'Edit bankroll');
    button.disabled = busy || (inHand && !canAdd(state));
  };
}
