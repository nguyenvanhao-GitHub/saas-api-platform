import { inject, Injectable } from '@angular/core';
import { ToastService } from './toast.service';
import { TranslationService } from './translation.service';

/** Copies a text and says whether it worked: a key that is shown once must not be lost silently. */
@Injectable({ providedIn: 'root' })
export class ClipboardService {
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(TranslationService);

  async copy(text: string, done: string): Promise<void> {
    try {
      // Missing on a page served without HTTPS, and a browser may refuse.
      await navigator.clipboard.writeText(text);
      this.toast.info(done);
    } catch {
      this.toast.warning(this.i18n.t('common.copy_failed'));
    }
  }
}
