import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { getFindState } from '../extensions/findReplace';
import { replaceTextMatches } from '../utils/find-text';
import { createModal } from '../shared/modal';

export const setupSearchReplace = (editor: Editor) => {
  const button = getContext(editor).root.getElementById('open-search-dialog-btn');
  if (!button) return;

  button.addEventListener('click', () => {
    const popupContent = createSearchReplacePopup(editor);

    (editor.commands as any).showPopup?.({
      html: popupContent,
      center: true,
      closeOnOutsideClick: true,
      onClose: () => {
        editor.commands.clearFind();
      },
    });
  });
};

function createSearchReplacePopup(editor: Editor): HTMLDivElement {
  const ctx = getContext(editor);
  const doc = ctx.doc;
  // Search terms are remembered per editor (decision O3); they used to be shared by all editors on the page.
  const last = (ctx.state.search ??= { term: '', replace: '', matchCase: false, wholeWord: false });
  const modal = createModal(
    {
      title: 'Find & Replace',
      width: '360px',
      onClose: () => {
        editor.commands.clearFind();
      },
    },
    editor,
  );

  const searchInput = modal.addTextInput({
    placeholder: 'Find in document…',
    value: last.term,
  });
  modal.addField('Find:', searchInput);

  const replaceInput = modal.addTextInput({
    placeholder: 'Replace with…',
    value: last.replace,
  });
  modal.addField('Replace with:', replaceInput);

  // Options row
  const optionsRow = doc.createElement('div');
  optionsRow.style.cssText = 'display: flex; gap: 16px; margin: 2px 0 6px; font-size: 12px; color: #475569;';

  const caseLabel = doc.createElement('label');
  caseLabel.style.cssText = 'display: flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;';
  const caseCheck = doc.createElement('input');
  caseCheck.type = 'checkbox';
  caseCheck.checked = last.matchCase;
  caseCheck.style.cursor = 'pointer';
  caseLabel.appendChild(caseCheck);
  caseLabel.appendChild(doc.createTextNode('Match case'));

  const wordLabel = doc.createElement('label');
  wordLabel.style.cssText = 'display: flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;';
  const wordCheck = doc.createElement('input');
  wordCheck.type = 'checkbox';
  wordCheck.checked = last.wholeWord;
  wordCheck.style.cursor = 'pointer';
  wordLabel.appendChild(wordCheck);
  wordLabel.appendChild(doc.createTextNode('Whole word'));

  optionsRow.appendChild(caseLabel);
  optionsRow.appendChild(wordLabel);
  modal.body.appendChild(optionsRow);

  // Status & Navigation
  const statusAndNav = doc.createElement('div');
  statusAndNav.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px;';

  const statusMsg = doc.createElement('div');
  statusMsg.style.cssText = 'font-size: 12px; color: #64748b; font-weight: 500; min-height: 18px;';

  const navBtns = doc.createElement('div');
  navBtns.style.cssText = 'display: flex; gap: 6px;';

  const updateSearch = (targetIndex?: number) => {
    const query = searchInput.value;
    last.term = query;
    last.replace = replaceInput.value;
    last.matchCase = caseCheck.checked;
    last.wholeWord = wordCheck.checked;

    if (!query) {
      editor.commands.clearFind();
      statusMsg.textContent = '';
      return;
    }

    const state = getFindState(editor.state);
    const index = targetIndex !== undefined ? targetIndex : state.index;

    editor.commands.setFindQuery({
      query,
      index,
      caseSensitive: caseCheck.checked,
      wholeWord: wordCheck.checked,
    });

    const updated = getFindState(editor.state);
    if (!updated.matches.length) {
      statusMsg.textContent = 'No matches found';
    } else {
      statusMsg.textContent = `${updated.index + 1} of ${updated.matches.length} matches`;
    }
  };

  const prevBtn = modal.createButton('◀ Prev', 'secondary', () => {
    const state = getFindState(editor.state);
    if (state.matches.length) {
      const nextIdx = (state.index - 1 + state.matches.length) % state.matches.length;
      updateSearch(nextIdx);
    }
  });
  prevBtn.style.padding = '4px 8px';
  prevBtn.style.fontSize = '12px';

  const nextBtn = modal.createButton('Next ▶', 'secondary', () => {
    const state = getFindState(editor.state);
    if (state.matches.length) {
      const nextIdx = (state.index + 1) % state.matches.length;
      updateSearch(nextIdx);
    }
  });
  nextBtn.style.padding = '4px 8px';
  nextBtn.style.fontSize = '12px';

  navBtns.appendChild(prevBtn);
  navBtns.appendChild(nextBtn);

  statusAndNav.appendChild(statusMsg);
  statusAndNav.appendChild(navBtns);
  modal.body.appendChild(statusAndNav);

  searchInput.addEventListener('input', () => updateSearch(0));
  caseCheck.addEventListener('change', () => updateSearch(0));
  wordCheck.addEventListener('change', () => updateSearch(0));

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      nextBtn.click();
    }
  });

  // Footer Actions
  const cancelBtn = modal.createButton('Close', 'secondary', () => {
    editor.commands.clearFind();
    (editor.commands as any).closePopup?.();
  });

  const replaceBtn = modal.createButton('Replace', 'secondary', () => {
    const state = getFindState(editor.state);
    if (!state.matches.length) return;
    const match = state.matches[state.index];
    if (!match) return;

    const tr = editor.state.tr;
    replaceTextMatches(tr, [match], replaceInput.value);
    editor.view.dispatch(tr);
    updateSearch();
  });

  const replaceAllBtn = modal.createButton('Replace All', 'primary', () => {
    const state = getFindState(editor.state);
    if (!state.matches.length) return;

    const tr = editor.state.tr;
    const replaced = replaceTextMatches(tr, state.matches, replaceInput.value);
    editor.view.dispatch(tr);
    statusMsg.textContent = `Replaced ${replaced} match${replaced === 1 ? '' : 'es'}`;
    editor.commands.clearFind();
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(replaceBtn);
  modal.actions.appendChild(replaceAllBtn);

  if (last.term) {
    setTimeout(() => updateSearch(0), 50);
  }

  return modal.card;
}
