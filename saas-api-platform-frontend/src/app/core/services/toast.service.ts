import { Injectable, inject, signal } from '@angular/core';
import { problemText } from '../utils/problem';
import { TranslationService } from './translation.service';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
}

/** Long texts stay longer; about the time a slow reader needs. */
const MS_PER_CHARACTER = 70;

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  readonly toasts = signal<ToastItem[]>([]);
  private readonly i18n = inject(TranslationService);
  private lastId = 0;

  success(message: string): void {
    this.show('success', message, 4000);
  }

  error(message: string): void {
    this.show('error', message, 5500);
  }

  info(message: string): void {
    this.show('info', message, 4000);
  }

  warning(message: string): void {
    this.show('warning', message, 5000);
  }

  /** A request did not work: the reason the API gave, else what the page says about it. */
  failure(error: unknown, fallback: string): void {
    this.error(this.reason(error, fallback));
  }

  /** The text of `failure`, for a page that shows it in a place of its own. */
  reason(error: unknown, fallback: string): string {
    const offline = (error as { status?: number } | null)?.status === 0;
    return offline ? this.i18n.t('toast.offline') : problemText(error) || fallback;
  }

  remove(id: string): void {
    this.toasts.update((current) => current.filter((t) => t.id !== id));
  }

  private show(type: ToastType, message: string, shortest: number): void {
    const id = `toast-${++this.lastId}`;
    const duration = Math.max(shortest, message.length * MS_PER_CHARACTER);
    const title = this.i18n.t(`toast.${type}`);
    this.toasts.update((current) => [...current, { id, type, title, message, duration }]);
    setTimeout(() => this.remove(id), duration);
  }
}
