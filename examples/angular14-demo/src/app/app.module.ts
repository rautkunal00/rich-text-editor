import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { WolkenEditorComponent } from 'wolken-rich-text-editor-angular';

import { AppComponent } from './app.component';

@NgModule({
  declarations: [AppComponent],
  // WolkenEditorComponent is standalone; Angular 14+ lets an NgModule import it directly.
  imports: [BrowserModule, ReactiveFormsModule, WolkenEditorComponent],
  bootstrap: [AppComponent],
})
export class AppModule {}
