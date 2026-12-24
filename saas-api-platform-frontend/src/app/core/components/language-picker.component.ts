import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ToastService } from '../services/toast.service';
import { Language, TranslationService } from '../services/translation.service';

/** Language menu used in the header, the sign-in pages and the public status page. */
@Component({
  selector: 'app-language-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label
      class="relative inline-flex items-center gap-1.5 h-[38px] rounded-xl bg-soft hover:bg-hover border border-line focus-within:border-brand-600 text-xs font-semibold text-ink cursor-pointer"
      [class]="compact() ? 'px-2 py-1.5' : 'px-3 py-1.5'"
    >
      <svg
        class="w-4 h-4 text-brand-700 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129"
        />
      </svg>
      <!-- What is shown; the native select on top opens the full list. -->
      @if (compact()) {
        <span class="lg:hidden uppercase font-mono">{{ i18n.currentLang() }}</span>
        <span class="hidden lg:inline">{{ currentLabel() }}</span>
      } @else {
        <span>{{ currentLabel() }}</span>
      }
      <select
        data-testid="language-picker"
        [attr.aria-label]="i18n.t('lang.label')"
        class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        (change)="choose($event)"
      >
        @for (lang of i18n.languages; track lang.code) {
          <option [value]="lang.code" [selected]="lang.code === i18n.currentLang()">
            {{ lang.label }}
          </option>
        }
      </select>
    </label>
  `,
})
export class LanguagePickerComponent {
  readonly i18n = inject(TranslationService);
  private readonly toast = inject(ToastService);
  /** Tighter padding for narrow headers. */
  readonly compact = input(false);
  readonly currentLabel = computed(
    () => this.i18n.languages.find((l) => l.code === this.i18n.currentLang())?.label ?? '',
  );

  async choose(event: Event): Promise<void> {
    const menu = event.target as HTMLSelectElement;
    try {
      await this.i18n.setLanguage(menu.value as Language);
    } catch {
      // The texts could not be loaded; the page stays in its language, and so does the menu.
      menu.value = this.i18n.currentLang();
      this.toast.error(this.i18n.t('lang.failed'));
    }
  }
}
