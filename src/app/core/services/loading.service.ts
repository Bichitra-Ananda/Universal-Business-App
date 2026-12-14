import { Injectable, computed, signal } from '@angular/core';

/**
 * Reference-counted loading state tracker.
 *
 * Supports concurrent operations using optional scope keys so overlapping
 * asynchronous tasks do not prematurely clear global or local loading indicators.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly activeCountsSignal = signal<ReadonlyMap<string, number>>(new Map());

  /** True when at least one loading scope is currently active. */
  readonly isLoading = computed(() => this.activeCountsSignal().size > 0);

  /**
   * Marks a loading operation as started for the given scope key.
   */
  start(scope = 'global'): void {
    this.activeCountsSignal.update((current) => {
      const next = new Map(current);
      next.set(scope, (next.get(scope) ?? 0) + 1);
      return next;
    });
  }

  /**
   * Decrements the active count for a loading scope and removes it when zero.
   */
  stop(scope = 'global'): void {
    this.activeCountsSignal.update((current) => {
      const count = current.get(scope);
      if (count === undefined) {
        return current;
      }
      const next = new Map(current);
      if (count <= 1) {
        next.delete(scope);
      } else {
        next.set(scope, count - 1);
      }
      return next;
    });
  }

  /**
   * Returns whether a specific named loading scope is currently active.
   */
  isScopeLoading(scope: string): boolean {
    return (this.activeCountsSignal().get(scope) ?? 0) > 0;
  }

  /**
   * Wraps an async operation in guaranteed `start()` / `stop()` calls.
   */
  async track<T>(operation: () => Promise<T>, scope = 'global'): Promise<T> {
    this.start(scope);
    try {
      return await operation();
    } finally {
      this.stop(scope);
    }
  }
}
