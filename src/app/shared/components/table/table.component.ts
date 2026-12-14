import { Component, computed, input, output, signal } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { LoadingIndicatorComponent } from '../loading-indicator/loading-indicator.component';
import { StateMessageComponent } from '../state-message/state-message.component';

export type SortDirection = 'asc' | 'desc';

/**
 * Strongly typed column descriptor for `<uba-table>`.
 */
export interface TableColumn<T> {
  /** Unique column key. Also used to read property `row[key]` unless `valueGetter` is provided. */
  readonly key: string;
  /** Header text displayed in `<th>`. */
  readonly header: string;
  /** Optional cell text alignment. */
  readonly align?: 'left' | 'center' | 'right';
  /** Enables click/keyboard sorting on this column. */
  readonly sortable?: boolean;
  /** Optional fixed CSS width (e.g., `'120px'`). */
  readonly width?: string;
  /** Optional custom formatter/extractor for display and sorting. */
  readonly valueGetter?: (row: T) => string | number | boolean;
}

/**
 * Reusable responsive data table with sorting, loading, empty, and error states.
 */
@Component({
  selector: 'uba-table',
  standalone: true,
  imports: [IconComponent, LoadingIndicatorComponent, StateMessageComponent],
  template: `
    @if (loading()) {
      <div class="uba-table-shell">
        <uba-loading-indicator mode="block" [label]="loadingLabel()" />
      </div>
    } @else if (errorMessage()) {
      <uba-state-message
        tone="error"
        title="Unable to load records"
        [description]="errorMessage() ?? ''"
        actionLabel="Retry"
        (actionClicked)="retry.emit()"
      />
    } @else if (sortedRows().length === 0) {
      <uba-state-message tone="empty" [title]="emptyTitle()" [description]="emptyDescription()" />
    } @else {
      <div class="uba-table-wrap">
        <table class="uba-table">
          <thead>
            <tr>
              @for (col of columns(); track col.key) {
                <th
                  [style.width]="col.width ?? null"
                  [class]="'uba-table__cell--' + (col.align ?? 'left')"
                  [attr.aria-sort]="getAriaSort(col)"
                >
                  @if (col.sortable) {
                    <button type="button" class="uba-table__sort-btn" (click)="toggleSort(col.key)">
                      <span>{{ col.header }}</span>
                      <uba-icon name="sort" [size]="14" />
                    </button>
                  } @else {
                    <span>{{ col.header }}</span>
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of sortedRows(); track trackRow(row, $index)) {
              <tr
                [class.uba-table__row--clickable]="rowClickable()"
                [attr.tabindex]="rowClickable() ? 0 : null"
                (click)="onRowClick(row)"
                (keydown.enter)="onRowClick(row)"
              >
                @for (col of columns(); track col.key) {
                  <td [class]="'uba-table__cell--' + (col.align ?? 'left')">
                    {{ getCellText(row, col) }}
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styleUrl: './table.component.scss',
})
export class TableComponent<T extends object> {
  readonly columns = input.required<readonly TableColumn<T>[]>();
  readonly rows = input.required<readonly T[]>();
  readonly loading = input(false);
  readonly loadingLabel = input('Loading records...');
  readonly errorMessage = input<string | null>(null);
  readonly emptyTitle = input('No records found');
  readonly emptyDescription = input('There are no items to display yet.');
  readonly rowClickable = input(false);
  readonly trackByFn = input<(row: T, index: number) => unknown>((_, index) => index);

  readonly retry = output<void>();
  readonly rowClicked = output<T>();

  protected readonly sortKey = signal<string | null>(null);
  protected readonly sortDirection = signal<SortDirection>('asc');

  protected readonly sortedRows = computed<readonly T[]>(() => {
    const data = this.rows();
    const activeKey = this.sortKey();
    if (!activeKey) {
      return data;
    }

    const column = this.columns().find((col) => col.key === activeKey);
    if (!column) {
      return data;
    }

    const direction = this.sortDirection() === 'asc' ? 1 : -1;
    return [...data].sort((a, b) => {
      const valA = this.extractComparableValue(a, column);
      const valB = this.extractComparableValue(b, column);
      if (valA === valB) {
        return 0;
      }
      return valA > valB ? direction : -direction;
    });
  });

  protected toggleSort(key: string): void {
    if (this.sortKey() === key) {
      this.sortDirection.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
      return;
    }
    this.sortKey.set(key);
    this.sortDirection.set('asc');
  }

  protected getAriaSort(col: TableColumn<T>): string | null {
    if (!col.sortable) {
      return null;
    }
    if (this.sortKey() !== col.key) {
      return 'none';
    }
    return this.sortDirection() === 'asc' ? 'ascending' : 'descending';
  }

  protected getCellText(row: T, col: TableColumn<T>): string {
    const raw = this.extractComparableValue(row, col);
    return raw === '' ? '—' : String(raw);
  }

  protected trackRow(row: T, index: number): unknown {
    return this.trackByFn()(row, index);
  }

  protected onRowClick(row: T): void {
    if (this.rowClickable()) {
      this.rowClicked.emit(row);
    }
  }

  private extractComparableValue(row: T, col: TableColumn<T>): string | number {
    if (col.valueGetter) {
      const value = col.valueGetter(row);
      return typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
    }
    const record = row as Record<string, unknown>;
    const raw = record[col.key];
    if (raw === null || raw === undefined) {
      return '';
    }
    if (typeof raw === 'number') {
      return raw;
    }
    return String(raw);
  }
}
