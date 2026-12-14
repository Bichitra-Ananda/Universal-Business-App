import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, effect, inject, input, output, viewChild } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

let nextDialogUniqueId = 1;

/**
 * Accessible modal dialog primitive supporting Escape dismissal, backdrop click,
 * focus capture, and focus restoration upon closing.
 */
@Component({
  selector: 'uba-dialog',
  standalone: true,
  imports: [IconComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (open()) {
      <div class="uba-dialog-backdrop" (click)="onBackdropClick($event)">
        <div
          #panel
          class="uba-dialog"
          [class]="'uba-dialog uba-dialog--' + size()"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="titleId"
          tabindex="-1"
          (click)="$event.stopPropagation()"
        >
          <header class="uba-dialog__header">
            <h2 class="uba-dialog__title" [id]="titleId">{{ title() }}</h2>
            <button
              type="button"
              class="uba-dialog__close"
              aria-label="Close dialog"
              (click)="closed.emit()"
            >
              <uba-icon name="close" [size]="18" />
            </button>
          </header>

          <div class="uba-dialog__body">
            <ng-content />
          </div>

          <footer class="uba-dialog__footer">
            <ng-content select="[dialog-footer]" />
          </footer>
        </div>
      </div>
    }
  `,
  styleUrl: './dialog.component.scss',
})
export class DialogComponent {
  private readonly document = inject(DOCUMENT);
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private previousFocusedElement: HTMLElement | null = null;

  protected readonly titleId = `uba-dialog-title-${nextDialogUniqueId++}`;

  readonly open = input(false);
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly closeOnBackdrop = input(true);

  readonly closed = output<void>();

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (isOpen) {
        const active = this.document.activeElement;
        this.previousFocusedElement = active instanceof HTMLElement ? active : null;
        queueMicrotask(() => {
          this.panelRef()?.nativeElement.focus();
        });
      } else if (this.previousFocusedElement) {
        this.previousFocusedElement.focus();
        this.previousFocusedElement = null;
      }
    });
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (this.closeOnBackdrop() && event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  protected onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }
}
