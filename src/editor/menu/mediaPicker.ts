import { getContext } from '../context';
import { Editor } from '@tiptap/core';
import { parseVideoUrl } from '../extensions/video';
import { createModal } from '../shared/modal';
import { sanitizeUrl } from '../security/urlPolicy';

export const setupMediaUpload = (editor: Editor) => {
  const { root, doc } = getContext(editor);
  const button = root.getElementById('media-upload-btn');
  if (!button) return;

  button.addEventListener('click', () => {
    (editor.commands as any).showPopup?.({
      html: createMediaInputPopup(editor),
      center: true,
      closeOnOutsideClick: true,
    });
  });
};

function createMediaInputPopup(editor: Editor): HTMLDivElement {
  const { doc } = getContext(editor);
  const modal = createModal({ title: 'Insert Media', width: '380px' }, editor);

  const input = modal.addTextInput({ placeholder: 'Paste YouTube, Vimeo, video, or audio URL…' });
  modal.addField(
    'Media URL or Embed Code:',
    input,
    'Supports YouTube (with timestamps), Vimeo, HTML5 Video (.mp4, .webm, .mov), or Audio (.mp3, .ogg, .wav).'
  );

  const errorDiv = doc.createElement('div');
  errorDiv.className = 'wolken-modal-error';
  errorDiv.style.display = 'none';
  modal.body.appendChild(errorDiv);

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });

  const insertBtn = modal.createButton('Insert Media', 'primary', () => {
    const raw = input.value.trim();
    if (!raw) return;

    // First check audio extensions
    const ext = raw.split('.').pop()?.split('?')[0]?.toLowerCase() || '';
    if (['mp3', 'ogg', 'wav'].includes(ext)) {
      // Security: same URL policy as the audio node (http/https/relative only).
      if (!sanitizeUrl(raw, 'media')) {
        errorDiv.textContent = 'Unsupported audio URL. Please use an http(s) link.';
        errorDiv.style.display = 'block';
        return;
      }
      (editor.commands as any).insertMedia?.({ src: raw, type: 'audio' });
      (editor.commands as any).closePopup?.();
      return;
    }

    // Check video url/embed
    const parsed = parseVideoUrl(raw);
    if (parsed) {
      editor.chain().focus().setVideo(parsed).run();
      (editor.commands as any).closePopup?.();
      return;
    }

    errorDiv.textContent = 'Unsupported media URL. Please use YouTube, Vimeo, or direct video/audio file links.';
    errorDiv.style.display = 'block';
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(insertBtn);

  return modal.card;
}
