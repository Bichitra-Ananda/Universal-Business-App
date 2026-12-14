import { Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';

export type InputFieldType = 'text' | 'password' | 'email' | 'number' | 'search' | 'date';

let nextInputUniqueId = 1;

/**
 * Accessible form input component implementing `ControlValueAccessor` for Angular Reactive Forms.
 *
 * Features:
 * - Automatic unique IDs associating `<label>`, `<input>`, hint, and error text.
 * - Optional password visibility toggle (`showPasswordToggle`).
 * - Consistent validation error and hint display.
 */
@Component({
  selector: 'uba-input',
  standalone: true,
  imports: [IconComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="uba-field" [class.uba-field--error]="!!errorMessage()">
      @if (label()) {
        <label class="uba-field__label" [attr.for]="inputId()">
          {{ label() }}
          @if (required()) {
            <span class="uba-field__required" aria-hidden="true">*</span>
          }
        </label>
      }

      <div class="uba-input-wrap">
        <input
          class="uba-input"
          [class.uba-input--with-toggle]="type() === 'password' && showPasswordToggle()"
          [id]="inputId()"
          [type]="resolvedType()"
          [value]="value()"
          [placeholder]="placeholder()"
          [disabled]="isDisabled()"
          [readOnly]="readonly()"
          [required]="required()"
          [attr.autocomplete]="autocomplete() || null"
          [attr.aria-invalid]="errorMessage() ? 'true' : null"
          [attr.aria-describedby]="describedById()"
          (input)="onInput($event)"
          (blur)="onBlur()"
        />

        @if (type() === 'password' && showPasswordToggle()) {
          <button
            type="button"
            class="uba-input-toggle"
            [attr.aria-label]="passwordVisible() ? 'Hide password' : 'Show password'"
            [attr.aria-pressed]="passwordVisible()"
            [disabled]="isDisabled()"
            (click)="togglePasswordVisibility()"
          >
            <uba-icon [name]="passwordVisible() ? 'eye-off' : 'eye'" [size]="16" />
          </button>
        }
      </div>

      @if (errorMessage()) {
        <p class="uba-field__error" [id]="errorId()" role="alert">
          {{ errorMessage() }}
        </p>
      } @else if (hint()) {
        <p class="uba-field__hint" [id]="hintId()">
          {{ hint() }}
        </p>
      }
    </div>
  `,
  styleUrl: './input.component.scss',
})
export class InputComponent implements ControlValueAccessor {
  private readonly uid = nextInputUniqueId++;

  readonly label = input<string>('');
  readonly type = input<InputFieldType>('text');
  readonly placeholder = input<string>('');
  readonly hint = input<string>('');
  readonly errorMessage = input<string | null>(null);
  readonly required = input(false);
  readonly readonly = input(false);
  readonly disabled = input(false);
  readonly autocomplete = input<string>('');
  readonly showPasswordToggle = input(true);

  protected readonly inputId = computed(() => `uba-input-${this.uid}`);
  protected readonly hintId = computed(() => `uba-input-hint-${this.uid}`);
  protected readonly errorId = computed(() => `uba-input-error-${this.uid}`);
  protected readonly describedById = computed(() => {
    if (this.errorMessage()) {
      return this.errorId();
    }
    if (this.hint()) {
      return this.hintId();
    }
    return null;
  });

  protected readonly value = signal<string>('');
  protected readonly cvaDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());
  protected readonly passwordVisible = signal(false);
  protected readonly resolvedType = computed<InputFieldType>(() =>
    this.type() === 'password' && this.passwordVisible() ? 'text' : this.type(),
  );

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null | undefined): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.value.set(target.value);
    this.onChange(target.value);
  }

  protected onBlur(): void {
    this.onTouched();
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((current) => !current);
  }
}
