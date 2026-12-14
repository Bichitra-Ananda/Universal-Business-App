import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button/button.component';
import { DialogComponent } from './dialog/dialog.component';
import { InputComponent } from './input/input.component';
import { SelectComponent, SelectOption } from './select/select.component';
import { TableColumn, TableComponent } from './table/table.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, InputComponent, SelectComponent],
  template: `
    <form [formGroup]="form">
      <uba-input formControlName="username" label="User ID" type="password" />
      <uba-select formControlName="role" label="Role" [options]="options" />
    </form>
  `,
})
class TestFormHostComponent {
  readonly form = new FormGroup({
    username: new FormControl('initial', { nonNullable: true }),
    role: new FormControl('admin', { nonNullable: true }),
  });

  readonly options: readonly SelectOption[] = [
    { label: 'Administrator', value: 'admin' },
    { label: 'Cashier', value: 'cashier' },
  ];
}

interface SampleRow {
  readonly id: number;
  readonly name: string;
}

describe('Shared UI components', () => {
  it('ButtonComponent emits clicked only when not disabled or loading', () => {
    const fixture = TestBed.createComponent(ButtonComponent);
    let clicks = 0;
    fixture.componentInstance.clicked.subscribe(() => {
      clicks++;
    });

    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    btn.click();
    expect(clicks).toBe(1);

    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    btn.click();
    expect(clicks).toBe(1);
    expect(btn.disabled).toBe(true);
  });

  it('InputComponent and SelectComponent synchronize values via ControlValueAccessor', () => {
    const fixture = TestBed.createComponent(TestFormHostComponent);
    fixture.detectChanges();

    const host = fixture.componentInstance;
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;

    expect(input.value).toBe('initial');
    expect(input.type).toBe('password');
    expect(select.value).toBe('admin');

    // Toggle password visibility button
    const toggleBtn = fixture.nativeElement.querySelector('.uba-input-toggle') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');

    input.value = 'updated';
    input.dispatchEvent(new Event('input'));
    select.value = 'cashier';
    select.dispatchEvent(new Event('change'));

    expect(host.form.controls.username.value).toBe('updated');
    expect(host.form.controls.role.value).toBe('cashier');
  });

  it('TableComponent renders rows, supports sorting, and shows empty/error states', () => {
    const fixture = TestBed.createComponent(TableComponent<SampleRow>);
    const columns: readonly TableColumn<SampleRow>[] = [
      { key: 'id', header: 'ID', sortable: true },
      { key: 'name', header: 'Name', sortable: true },
    ];

    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', [
      { id: 2, name: 'Beta' },
      { id: 1, name: 'Alpha' },
    ]);
    fixture.detectChanges();

    const sortButtons = fixture.nativeElement.querySelectorAll(
      '.uba-table__sort-btn',
    ) as NodeListOf<HTMLButtonElement>;
    sortButtons[1]!.click(); // Sort by Name ASC
    fixture.detectChanges();

    const firstRowCells = fixture.nativeElement.querySelectorAll('tbody tr:first-child td');
    expect(firstRowCells[1]?.textContent?.trim()).toBe('Alpha');

    fixture.componentRef.setInput('rows', []);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No records found');

    fixture.componentRef.setInput('errorMessage', 'Disk read error');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Disk read error');
  });

  it('DialogComponent renders when open and emits closed on Escape key', () => {
    const fixture = TestBed.createComponent(DialogComponent);
    let closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => {
      closedCount++;
    });

    fixture.componentRef.setInput('title', 'Confirm');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedCount).toBe(1);
  });
});
