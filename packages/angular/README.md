# wolken-rich-text-editor-angular

Angular wrapper around the `<wolken-rich-text-editor>` custom element: a standalone component that implements `ControlValueAccessor`. All toolbar, dialog and editor behavior lives in the core package (`wolken-rich-text-editor`).

It is compiled with Angular 14 in Ivy partial mode, so it works in Angular **14 and every later version**.

```bash
npm install wolken-rich-text-editor wolken-rich-text-editor-angular
```

```ts
// Standalone component (or add WolkenEditorComponent to an NgModule's imports)
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, WolkenEditorComponent],
  template: `<wolken-rich-text-editor-ng [formControl]="body" height="300px" [displayWordCount]="true"></wolken-rich-text-editor-ng>`,
})
export class EditorPage {
  body = new FormControl('<p>Hello</p>', { nonNullable: true });
}
```

Works with `formControlName`, `[formControl]` and `[(ngModel)]`. No `CUSTOM_ELEMENTS_SCHEMA` is needed. The core package is imported in `ngAfterViewInit`, so the component is safe under server-side rendering.

## Inputs

| Input | Type | Live | Description |
| :--- | :--- | :--- | :--- |
| `format` | `'html' \| 'markdown'` | yes | Format of the form value. Switching re-reads the document and updates the form value. Default `'html'`. |
| `disabled` | `boolean` | yes | Read-only mode. The form control's `disable()` / `enable()` works too. |
| `onImageUpload` | `(file) => Promise<string>` | yes | Uploads a picked image and resolves to its URL. |
| `onAiAsk` | `({ selectedText, instruction }) => Promise<string>` | yes | Handler for "Ask AI". |
| `height`, `width` | `string` | no | E.g. `'300px'`, `'100%'`. |
| `showToolbar` | `boolean` | no | Default `true`. |
| `showMenu`, `resize`, `displayWordCount`, `quickActions` | `boolean` | no | Same as the core element's options. |
| `cssFiles` | `string` | no | Comma-separated stylesheet URLs loaded into the editor's shadow root. |
| `characterLimit` | `number \| null` | no | Maximum characters. |

Inputs marked "no" are read when the editor is created.

## Outputs

`contentChange` (content in `format`), `ready` (the component), `editorFocus`, `editorBlur`. Blur also marks the form control as touched.

## Methods (via `@ViewChild(WolkenEditorComponent)`)

`getValue()`, `getHTML()`, `getMarkdown()`, `getText()`, `setContent(content, { format })` (promises) and `nativeEditor` (the underlying custom element).

## Limitations

The core editor keeps some state in module-level globals, so use one editor per page.

## Build

```bash
npm run build   # installs the Angular 14 toolchain into build-tools/, then ng-packagr -> dist/
```

`build-tools/` holds the Angular 14 compiler in its own `node_modules`, so those `@angular/*` copies are never picked up by apps that use the wrapper. Publish from `dist/`.

Demo: [`examples/angular14-demo`](../../examples/angular14-demo).
