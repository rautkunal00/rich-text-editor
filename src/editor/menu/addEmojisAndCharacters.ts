import { Editor } from "@tiptap/core";
import { getContext } from '../context';
import { createModal } from "../shared/modal";

export const addEmojisAndCharacters = (editor: Editor) => {
  const { root, doc } = getContext(editor);
  const button = root.getElementById('insert-emoji-char-btn');
  button?.addEventListener('click', () => {
    const modal = createEmojiPopup(editor);

    (editor.commands as any).showPopup?.({
      html: modal.card,
      center: true,
      closeOnOutsideClick: true,
    });
  });
};

const createEmojiPopup = (editor: Editor) => {
  const { doc } = getContext(editor);
  const categories: Record<string, string[]> = {
    Emoji: ['😀', '😂', '😍', '😎', '👍', '🎉', '❤️', '🔥', '✨', '🚀', '💡', '✅', '⚠️', '⭐', '👏', '🎯'],
    Symbols: ['©', '®', '™', '✓', '∞', '§', '¶', '•', '—', '–', '†', '‡', '°', 'µ', '←', '→'],
    Math: ['+', '-', '×', '÷', '=', '≠', '≈', '<', '>', '≤', '≥', '±', 'π', '∑', '√', '∫'],
  };

  const modal = createModal({ title: 'Insert Emoji & Symbol', width: '320px' }, editor);

  const tabHeader = doc.createElement('div');
  tabHeader.style.cssText = 'display: flex; gap: 4px; background: #f1f5f9; padding: 3px; border-radius: 6px; margin-bottom: 10px;';

  const tabContent = doc.createElement('div');
  tabContent.style.cssText = 'display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; min-height: 80px;';

  let activeTab = 'Emoji';

  const renderTab = (tabName: string) => {
    activeTab = tabName;
    tabContent.innerHTML = '';

    categories[tabName].forEach((char) => {
      const charBtn = doc.createElement('button');
      charBtn.type = 'button';
      charBtn.textContent = char;
      charBtn.style.cssText = 'display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; font-size: 16px; border: 1px solid #e2e8f0; border-radius: 6px; background: #ffffff; cursor: pointer; transition: all 0.15s ease;';

      charBtn.addEventListener('mouseenter', () => {
        charBtn.style.backgroundColor = '#eff6ff';
        charBtn.style.borderColor = '#93c5fd';
        charBtn.style.transform = 'scale(1.1)';
      });
      charBtn.addEventListener('mouseleave', () => {
        charBtn.style.backgroundColor = '#ffffff';
        charBtn.style.borderColor = '#e2e8f0';
        charBtn.style.transform = 'scale(1)';
      });

      charBtn.addEventListener('click', () => {
        editor.chain().focus().insertContent(char).run();
        (editor.commands as any).closePopup?.();
      });

      tabContent.appendChild(charBtn);
    });
  };

  Object.keys(categories).forEach((tabName) => {
    const tabBtn = doc.createElement('button');
    tabBtn.type = 'button';
    tabBtn.textContent = tabName;
    tabBtn.style.cssText = 'flex: 1; padding: 5px 8px; border: none; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: all 0.15s ease;';

    const updateTabStyles = () => {
      Array.from(tabHeader.children).forEach((child) => {
        const btn = child as HTMLElement;
        const isActive = btn.textContent === activeTab;
        btn.style.background = isActive ? '#ffffff' : 'transparent';
        btn.style.color = isActive ? '#0f172a' : '#64748b';
        btn.style.boxShadow = isActive ? '0 1px 2px rgba(0,0,0,0.06)' : 'none';
      });
    };

    tabBtn.addEventListener('click', () => {
      renderTab(tabName);
      updateTabStyles();
    });

    tabHeader.appendChild(tabBtn);
  });

  renderTab(activeTab);

  // Initialize active button styling
  Array.from(tabHeader.children).forEach((child) => {
    const btn = child as HTMLElement;
    const isActive = btn.textContent === activeTab;
    btn.style.background = isActive ? '#ffffff' : 'transparent';
    btn.style.color = isActive ? '#0f172a' : '#64748b';
    btn.style.boxShadow = isActive ? '0 1px 2px rgba(0,0,0,0.06)' : 'none';
  });

  modal.body.appendChild(tabHeader);
  modal.body.appendChild(tabContent);

  const cancelBtn = modal.createButton('Close', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });
  modal.actions.appendChild(cancelBtn);

  return modal;
};
