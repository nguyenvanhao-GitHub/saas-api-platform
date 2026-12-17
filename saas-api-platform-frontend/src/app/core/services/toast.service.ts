import { Injectable, inject, signal } from '@angular/core';
import { TranslationService } from './translation.service';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration: number;
  createdAt: number;
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  public toasts = signal<ToastItem[]>([]);
  private readonly i18n = inject(TranslationService);

  show(type: ToastType, message: string, title?: string, duration: number = 4500): void {
    const id = Math.random().toString(36).substring(2, 9);
    const friendlyMessage = this.humanizeMessage(message);
    const friendlyTitle = title || this.getDefaultTitle(type);

    const newToast: ToastItem = {
      id,
      type,
      title: friendlyTitle,
      message: friendlyMessage,
      duration,
      createdAt: Date.now(),
    };

    this.toasts.update((current) => [...current, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        this.remove(id);
      }, duration);
    }
  }

  success(message: string, title?: string, duration: number = 4000): void {
    this.show('success', message, title, duration);
  }

  error(message: string, title?: string, duration: number = 5500): void {
    this.show('error', message, title, duration);
  }

  info(message: string, title?: string, duration: number = 4000): void {
    this.show('info', message, title, duration);
  }

  warning(message: string, title?: string, duration: number = 5000): void {
    this.show('warning', message, title, duration);
  }

  remove(id: string): void {
    this.toasts.update((current) => current.filter((t) => t.id !== id));
  }

  clear(): void {
    this.toasts.set([]);
  }

  private getDefaultTitle(type: ToastType): string {
    switch (type) {
      case 'success':
        return this.i18n.t('toast.success');
      case 'error':
        return this.i18n.t('toast.error');
      case 'warning':
        return this.i18n.t('toast.warning');
      case 'info':
        return this.i18n.t('toast.info');
    }
  }

  private humanizeMessage(raw: string): string {
    if (!raw) return this.i18n.t('toast.done');
    if (typeof raw !== 'string') return JSON.stringify(raw);

    if (raw.includes('Http failure response') || raw.includes('Unknown Error')) {
      return this.i18n.t('toast.offline');
    }
    if (raw.includes('401') || raw.includes('Unauthorized') || raw.includes('Bad credentials')) {
      return this.i18n.t('toast.unauthorized');
    }
    if (raw.includes('403') || raw.includes('Forbidden') || raw.includes('Access Denied')) {
      return this.i18n.t('toast.forbidden');
    }
    if (
      raw.includes('429') ||
      raw.includes('Too Many Requests') ||
      raw.includes('Rate limit exceeded')
    ) {
      return this.i18n.t('toast.rate_limited');
    }
    return raw;
  }
}
