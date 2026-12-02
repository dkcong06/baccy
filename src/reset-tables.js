export function bindResetTables(reset) {
  const button = document.querySelector('#reset-tables-button');
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog reset-tables-dialog';
  dialog.setAttribute('aria-labelledby', 'reset-tables-title');
  dialog.setAttribute('aria-describedby', 'reset-tables-description');
  dialog.innerHTML = `
    <h2 id="reset-tables-title">Reset all games?</h2>
    <p id="reset-tables-description">The shared bankroll will return to $1,000. Current bets, unfinished hands, and session history for all games will be cleared.</p>
    <p class="form-error" role="alert" hidden></p>
    <form method="dialog" class="reset-tables-actions">
      <button type="submit" class="quiet-button" autofocus>Cancel</button>
      <button type="button" class="primary-button">Reset all games</button>
    </form>`;
  document.body.append(dialog);

  const message = dialog.querySelector('[role="alert"]');
  button.addEventListener('click', () => {
    message.textContent = '';
    message.hidden = true;
    dialog.showModal();
  });
  const confirm = dialog.querySelector('.primary-button');
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    try {
      await reset();
      dialog.close();
    } catch {
      message.textContent = 'Could not save the reset. Check that browser storage is available and try again.';
      message.hidden = false;
    } finally {
      confirm.disabled = false;
    }
  });
}
