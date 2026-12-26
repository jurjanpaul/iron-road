// Every dialog: a head (its heading, with the ? and the × at the top right) over a body, ending in a button that
// closes it; a long one scrolls as a whole page, all of it together. Callers redraw the returned body with fillSheet.
// The game goes on meanwhile, unless the dialog pauses it (the Game menu); body.live, if a dialog sets it, is called
// when the cash changes (what can be paid for). Its ? opens the help at the dialog's chapter (`help`; or
// body.helpTopic, a function, where it depends on the view). One dialog at a time, in #modal.
import { $, fillSheet } from './common.js';
import { sayHTML } from '../lang/index.js';

// st: the screen's state (modalOpen, modalPauses); help(topic) opens the help; onClose: after a dialog closes (not quietly)
export function createModal({ st: uiState, help, onClose, signal }) {
  const modal = $('#modal');
  function openModal(html, cls = '', { pause = false, help = 'introduction' } = {}) {
    modal.innerHTML = `<div class="sheet ${cls}"><div class="sheet-head"><div class="head-content"></div><button class="help-x" data-help-here aria-label="${sayHTML('help.title')}" title="${sayHTML('help.title')}">?</button><button class="close-x" data-close aria-label="${sayHTML('common.close')}" title="${sayHTML('common.close')}">×</button></div><div class="sheet-body"></div></div>`;
    modal.hidden = false; modal.scrollTop = 0; uiState.modalOpen = true; uiState.modalPauses = pause; // (each dialog from its top)
    const body = modal.querySelector('.sheet-body');
    body.helpDefault = help;
    fillSheet(body, html);
    return body;
  }
  function closeModal({ quiet = false } = {}) {
    modal.hidden = true; modal.innerHTML = ''; uiState.modalOpen = false; uiState.modalPauses = false;
    if (!quiet) onClose();
  }
  modal.addEventListener('click', event => {
    if (event.target === modal && !modal.querySelector('.intro')) closeModal();
    if (event.target.closest('[data-close]')) closeModal();
    if (event.target.closest('[data-help-here]')) { const body = modal.querySelector('.sheet-body'); help(body.helpTopic?.() ?? body.helpDefault); }
  }, { signal });
  // the open dialog's body (null when none is open), for keeping it up to date
  const openBody = () => modal.querySelector('.sheet-body');
  return { openModal, closeModal, openBody };
}
