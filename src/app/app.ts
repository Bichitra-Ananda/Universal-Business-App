import { Component } from '@angular/core';
import { AppShellComponent } from '@layout/app-shell/app-shell.component';

/**
 * Root standalone application component.
 *
 * Mounts the shared responsive application shell (`AppShellComponent`).
 */
@Component({
  imports: [AppShellComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
