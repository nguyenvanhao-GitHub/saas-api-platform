import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MyOrganization } from '../models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TranslationService } from '../services/translation.service';
import { Action } from '../utils/action';
import { loader } from '../utils/loader';
import { reenter } from '../utils/reenter';
import { LoadStateComponent } from './load-state.component';

/** Header menu to move the session into another organization of the user, or into a new one. */
@Component({
  selector: 'app-org-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, LoadStateComponent],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    <div class="relative">
      <button
        #menuButton
        type="button"
        (click)="toggle()"
        [attr.aria-expanded]="open()"
        [title]="i18n.t('org.switch')"
        class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200"
      >
        <span
          aria-hidden="true"
          class="w-5 h-5 rounded-md bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-[10px] font-bold text-white"
        >
          {{ auth.organization()?.name?.charAt(0) ?? '?' }}
        </span>
        <span class="max-w-[72px] sm:max-w-[140px] truncate">{{ auth.organization()?.name }}</span>
        @if (auth.organization(); as org) {
          <span class="hidden sm:inline text-[10px] text-slate-400">{{
            i18n.t('role.' + org.role)
          }}</span>
        }
      </button>

      @if (open()) {
        <div
          class="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 mt-2 sm:w-72 rounded-xl border border-slate-700 bg-slate-900 shadow-xl z-50 p-1"
        >
          <app-load-state [of]="listLoad" (retry)="load()" class="max-h-72 overflow-y-auto">
            @for (org of organizations(); track org.id) {
              <button
                type="button"
                (click)="switchTo(org)"
                [disabled]="org.id === auth.organization()?.id || changing.busy()"
                [attr.aria-current]="org.id === auth.organization()?.id"
                class="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs hover:bg-slate-800 disabled:opacity-60"
              >
                <span class="text-slate-200 truncate">{{ org.name }}</span>
                <span
                  class="shrink-0 text-[10px]"
                  [class]="org.suspended ? 'text-rose-300' : 'text-slate-400'"
                  >{{ i18n.t(org.suspended ? 'orgs.suspended' : 'role.' + org.role) }}</span
                >
              </button>
            }
          </app-load-state>
          <div class="border-t border-slate-800 mt-1 pt-1">
            @if (naming()) {
              <form ngNativeValidate (ngSubmit)="create()" class="p-2 space-y-2">
                <label class="field-label">
                  {{ i18n.t('org.name') }}
                  <input
                    #newName
                    name="name"
                    required
                    minlength="2"
                    maxlength="120"
                    autocomplete="organization"
                    [(ngModel)]="name"
                    class="field"
                  />
                </label>
                <button type="submit" [disabled]="changing.busy()" class="btn-main w-full">
                  {{ i18n.t('org.create') }}
                </button>
              </form>
            } @else {
              <button
                type="button"
                (click)="naming.set(true)"
                class="w-full px-3 py-2 rounded-lg text-left text-xs font-semibold text-brand-300 hover:bg-slate-800"
              >
                {{ i18n.t('org.new') }}
              </button>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class OrgSwitcherComponent {
  protected readonly i18n = inject(TranslationService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');

  protected readonly open = signal(false);
  /** The form for a new organization is shown. */
  protected readonly naming = signal(false);
  protected name = '';
  protected readonly organizations = signal<MyOrganization[]>([]);
  protected readonly listLoad = loader();
  protected readonly changing = new Action();

  toggle(): void {
    this.naming.set(false);
    this.open.update((value) => !value);
    if (this.open()) this.load();
  }

  protected load(): void {
    this.listLoad.run(this.auth.listOrganizations(), (list) => this.organizations.set(list));
  }

  /** Escape. The focus goes back to where the menu was opened, not to the start of the page. */
  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.menuButton().nativeElement.focus();
  }

  protected onDocumentClick(event: Event): void {
    // A button that its own click took away is no longer inside, but it was.
    const target = event.target as Node;
    if (target.isConnected && !this.host.nativeElement.contains(target)) this.open.set(false);
  }

  switchTo(org: MyOrganization): void {
    this.changing.run(this.auth.switchOrganization(org.id), {
      next: () => this.enter('org.switched', org.name),
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('org.switch_failed')),
    });
  }

  protected create(): void {
    const name = this.name.trim();
    this.changing.run(this.auth.createOrganization(name), {
      next: () => {
        this.name = '';
        this.enter('org.created', name);
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('org.create_failed')),
    });
  }

  private enter(message: string, name: string): void {
    this.open.set(false);
    this.toast.success(this.i18n.t(message, { name }));
    void reenter(this.router);
  }
}
