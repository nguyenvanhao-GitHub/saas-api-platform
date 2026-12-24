import { signal } from '@angular/core';
import { finalize, Observable, Observer } from 'rxjs';

/**
 * Sends one change at a time: a second click while the first is on its way
 * does nothing, so nothing is created twice. Bind `busy` to the button.
 */
export class Action {
  private readonly running = signal(false);
  readonly busy = this.running.asReadonly();

  run<T>(request: Observable<T>, on: Partial<Observer<T>>): void {
    if (this.running()) return;
    this.running.set(true);
    request.pipe(finalize(() => this.running.set(false))).subscribe(on);
  }
}
