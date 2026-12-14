import { Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Option item rendered inside `<uba-select>`.
 */
export interface SelectOption {
  readonly label: string;
  readonly value: string;
  readonly disabled?: boolean;
}

let nextSelectUniqueId = 1;

/**
 * Accessible select dropdown implementing `ControlValueAccessor` for Angular Reactive Forms.
 */
@Component({
  selector: 'uba-select',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="uba-field" [class.uba-field--error]="!!errorMessage()">
      @if (label()) {
        <label class="uba-field__label" [attr.for]="selectId()">
          {{ label() }}
          @if (required()) {
            <span class="uba-field__required" aria-hidden="true">*</span>
          }
        </label>
      }

      <select
        class="uba-select"
        [id]="selectId()"
        [value]="value()"
        [disabled]="isDisabled()"
        [required]="required()"
        [attr.aria-invalid]="errorMessage() ? 'true' : null"
        [attr.aria-describedby]="describedById()"
        (change)="onSelectChange($event)"
        (blur)="onBlur()"
      >
        @if (placeholder()) {
          <option value="" disabled [selected]="value() === ''">
            {{ placeholder() }}
          </option>
        }
        @for (option of options(); track option.value) {
          <option
            [value]="option.value"
            [disabled]="!!option.disabled"
            [selected]="value() === option.value"
          >
            {{ option.label }}
          </option>
        }
      </select>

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
  styleUrl: './select.component.scss',
})
export class SelectComponent implements ControlValueAccessor {
  private readonly uid = nextSelectUniqueId++;

  readonly label = input<string>('');
  readonly options = input.required<readonly SelectOption[]>();
  readonly placeholder = input<string>('');
  readonly hint = input<string>('');
  readonly errorMessage = input<string | null>(null);
  readonly required = input(false);
  readonly disabled = input(false);

  protected readonly selectId = computed(() => `uba-select-${this.uid}`);
  protected readonly hintId = computed(() => `uba-select-hint-${this.uid}`);
  protected readonly errorId = computed(() => `uba-select-error-${this.uid}`);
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

  protected onSelectChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.value.set(target.value);
    this.onChange(target.value);
  }

  protected onBlur(): void {
    this.onTouched();
  }
}
