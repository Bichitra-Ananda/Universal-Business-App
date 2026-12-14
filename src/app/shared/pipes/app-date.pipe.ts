import { Pipe, PipeTransform, inject } from '@angular/core';
import { AppPreferencesService } from '@core/services/app-preferences.service';

/**
 * Formats an ISO timestamp or `Date` using the user's persisted `dateFormat` preference.
 */
@Pipe({
  name: 'ubaDate',
  standalone: true,
  pure: false,
})
export class AppDatePipe implements PipeTransform {
  private readonly prefs = inject(AppPreferencesService);

  transform(value: string | Date | null | undefined): string {
    return this.prefs.formatDate(value);
  }
}
