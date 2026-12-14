import { Pipe, PipeTransform, inject } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';

/**
 * Formats a numeric value using the user's persisted `currencyCode` preference.
 */
@Pipe({
  name: 'ubaCurrency',
  standalone: true,
  pure: false,
})
export class AppCurrencyPipe implements PipeTransform {
  private readonly prefs = inject(AppPreferencesService);

  transform(value: number | null | undefined): string {
    return this.prefs.formatCurrency(value);
  }
}
