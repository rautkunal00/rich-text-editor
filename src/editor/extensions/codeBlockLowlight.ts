import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { createLowlight, common } from 'lowlight';

export const lowlight = createLowlight(common);

export const CodeBlockWithSyntax = CodeBlockLowlight.configure({
  lowlight,
});
