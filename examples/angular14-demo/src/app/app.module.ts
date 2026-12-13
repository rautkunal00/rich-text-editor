import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { RichTextEditorComponent } from '@rautkunal00/rich-text-editor-angular';

import { AppComponent } from './app.component';

@NgModule({
  declarations: [AppComponent],
  // RichTextEditorComponent is standalone; Angular 14+ lets an NgModule import it directly.
  imports: [BrowserModule, ReactiveFormsModule, RichTextEditorComponent],
  bootstrap: [AppComponent],
})
export class AppModule {}
