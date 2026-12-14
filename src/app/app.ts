import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { environment } from '@env/environment';

/**
 * Root standalone application component.
 *
 * Hosts the top-level router outlet. Application chrome (sidebar, header,
 * notifications, and theme switching) will be mounted through the layout
 * shell in Phase 2.
 */
@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  /** Application display title sourced from compile-time environment metadata. */
  protected readonly title = signal(environment.appName);

  /** Semantic application version sourced from compile-time environment metadata. */
  protected readonly version = signal(environment.appVersion);
}
