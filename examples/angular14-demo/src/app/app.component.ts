import { Component, ViewChild } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { RichTextEditorComponent } from '@rautkunal00/rich-text-editor-angular';
import type { AiAskHandler, AiAskPayload, ContentFormat, ImageUploadHandler } from '@rautkunal00/rich-text-editor-angular';

const INITIAL_CONTENT = `
  <h2>Wolken editor in Angular 14</h2>
  <p>Bound through <code>formControlName</code> inside a typed <code>FormGroup</code>, like any other form control.</p>
  <ul><li>Bullet and numbered lists</li><li>Tables</li><li>Images</li><li>Text color &amp; highlight</li></ul>
`;

// Demo-only "upload": reads the file as a data URL instead of calling a backend.
// Replace with a real upload request in your app.
const demoImageUpload: ImageUploadHandler = (file: File) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

// Demo-only "AI": returns canned text instead of calling a model.
// Replace with a request to your own backend (which holds the API key).
const demoAiAsk: AiAskHandler = async ({ selectedText, instruction }: AiAskPayload) => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  return selectedText
    ? `[${instruction}] ${selectedText.split(' ').reverse().join(' ')}`
    : `[${instruction}] Generated placeholder text from the demo AI handler.`;
};

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  // Typed reactive forms are new in Angular 14
  readonly form = new FormGroup({
    body: new FormControl(INITIAL_CONTENT, { nonNullable: true }),
  });

  readonly onImageUpload = demoImageUpload;
  readonly onAiAsk = demoAiAsk;

  format: ContentFormat = 'html';
  ready = false;
  events: string[] = [];

  @ViewChild(RichTextEditorComponent) private editor?: RichTextEditorComponent;

  get body(): FormControl<string> {
    return this.form.controls.body;
  }

  log(entry: string): void {
    this.events = [`${new Date().toLocaleTimeString()}  ${entry}`, ...this.events].slice(0, 6);
  }

  onReady(): void {
    this.ready = true;
    this.log('ready');
  }

  /** The wrapper re-reads the document in the new format and updates the form value itself. */
  setFormat(format: ContentFormat): void {
    this.format = format;
  }

  toggleDisabled(): void {
    if (this.body.disabled) this.body.enable();
    else this.body.disable();
  }

  setFromForm(): void {
    this.body.setValue('<p>Content set from the form with <strong>setValue()</strong>.</p>');
  }

  setViaApi(): void {
    this.editor?.setContent('<p>Content replaced through the component\'s <code>setContent()</code>.</p>', { format: 'html' });
  }
}
