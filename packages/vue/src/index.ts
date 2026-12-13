import type { App } from 'vue';
import { WolkenEditor } from './WolkenEditor';

export { WolkenEditor };
export type { WolkenEditorExposed } from './WolkenEditor';
export type {
  AiAskHandler,
  AiAskPayload,
  ContentFormat,
  ImageUploadHandler,
} from '@rautkunal00/rich-text-editor';

/** Optional plugin: `app.use(WolkenEditorPlugin)` registers `<WolkenEditor>` globally. */
export const WolkenEditorPlugin = {
  install(app: App) {
    app.component('WolkenEditor', WolkenEditor);
  },
};
