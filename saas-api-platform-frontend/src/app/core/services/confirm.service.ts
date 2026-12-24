import { Injectable, signal } from '@angular/core';

export interface ConfirmQuestion {
  message: string;
  /** Label of the button that goes ahead, naming what it does. */
  action: string;
  /** Red button for what cannot be undone. */
  danger: boolean;
}

/** Asks before an action, in the console's own dialog instead of the browser's. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private answer?: (yes: boolean) => void;
  readonly question = signal<ConfirmQuestion | null>(null);

  ask(message: string, action: string, danger = true): Promise<boolean> {
    this.reply(false);
    return new Promise((resolve) => {
      this.answer = resolve;
      this.question.set({ message, action, danger });
    });
  }

  reply(yes: boolean): void {
    const answer = this.answer;
    this.answer = undefined;
    this.question.set(null);
    answer?.(yes);
  }
}
