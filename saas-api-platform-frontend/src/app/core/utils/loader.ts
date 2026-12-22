import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';

export type LoadStatus = 'loading' | 'ready' | 'failed';

/**
 * Loads one part of a page and remembers how that went, so that "still
 * loading" and "could not load" are never shown as "there is nothing here".
 *
 * A new run drops the one before it: a slow answer to an old question cannot
 * replace the answer to a newer one.
 */
export class Loader {
  private readonly current = signal<LoadStatus>('loading');
  private readonly reason = signal('');
  private running?: Subscription;

  /** 'loading' until the first answer; reloading keeps what is on screen. */
  readonly status = this.current.asReadonly();
  /** What the server said about the failure, if it said anything. */
  readonly detail = this.reason.asReadonly();

  constructor(destroyRef: DestroyRef) {
    destroyRef.onDestroy(() => this.running?.unsubscribe());
  }

  run<T>(request: Observable<T>, show: (value: T) => void): void {
    this.running?.unsubscribe();
    const running = (this.running = new Subscription());
    if (this.current() === 'failed') this.current.set('loading');
    running.add(
      request.subscribe({
        next: (value) => {
          this.current.set('ready');
          show(value);
        },
        error: (error: HttpErrorResponse) => {
          this.reason.set(error?.error?.detail ?? '');
          this.current.set('failed');
        },
      }),
    );
  }

  /** Forget the content: the next answer is about something else. */
  reset(): void {
    this.current.set('loading');
  }
}

/** Call in a field initializer; stops with the component. */
export const loader = () => new Loader(inject(DestroyRef));
