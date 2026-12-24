import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { AdminOrganization } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LocalizedNumberPipe } from '../../../core/pipes/localized-number.pipe';
import { ConfirmService } from '../../../core/services/confirm.service';
import { OrganizationAdminService } from '../../../core/services/organization-admin.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

/** Every organization, and the switch that stops its traffic. */
@Component({
  selector: 'app-admin-organizations',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardTableDirective,
    DialogComponent,
    FormsModule,
    LoadStateComponent,
    LocalizedDatePipe,
    LocalizedNumberPipe,
    PaginationComponent,
  ],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('orgs.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ t('orgs.subtitle') }}</p>
      </div>

      <form (ngSubmit)="find()" class="flex flex-col sm:flex-row gap-2 sm:items-center">
        <input
          type="search"
          name="search"
          maxlength="100"
          [(ngModel)]="query"
          [placeholder]="t('orgs.search')"
          [attr.aria-label]="t('orgs.search')"
          class="flex-1 min-w-0 sm:max-w-md px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
        />
        <button type="submit" class="btn-plain">{{ t('admin.search_btn') }}</button>
        <label class="sm:ml-auto flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            name="suspended"
            [ngModel]="onlySuspended()"
            (ngModelChange)="onlySuspended.set($event); goTo(0)"
          />
          {{ t('orgs.only_suspended') }}
        </label>
      </form>

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="listLoad" (retry)="load()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ t('orgs.th_name') }}</th>
                  <th class="py-3.5 px-6">{{ t('orgs.th_owner') }}</th>
                  <th class="py-3.5 px-6">{{ t('orgs.th_members') }}</th>
                  <th class="py-3.5 px-6">{{ t('admin.th_created') }}</th>
                  <th class="py-3.5 px-6">{{ t('admin.th_status') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ t('inv.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (org of organizations(); track org.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6">
                      <span class="block font-semibold text-white">{{ org.name }}</span>
                      <span class="text-slate-400 font-mono">{{ org.slug }}</span>
                    </td>
                    <td class="py-4 px-6 text-slate-300 font-mono">{{ org.ownerEmail }}</td>
                    <td class="py-4 px-6 text-slate-300">{{ org.members | appNumber }}</td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ org.createdAt | appDate: 'mediumDate' }}
                    </td>
                    <td class="py-4 px-6 text-slate-400">
                      <span
                        class="px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap"
                        [class]="
                          org.suspendedAt
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        "
                      >
                        {{ t(org.suspendedAt ? 'orgs.suspended' : 'account_status.ACTIVE') }}
                      </span>
                      @if (org.suspendedAt) {
                        <span class="block mt-1.5">
                          {{ org.suspendedAt | appDate: 'mediumDate' }} · {{ org.suspendedReason }}
                        </span>
                      }
                    </td>
                    <td class="py-4 px-6 text-right">
                      @if (org.suspendedAt) {
                        <button
                          type="button"
                          (click)="resume(org)"
                          [disabled]="saving.busy()"
                          class="btn-quiet"
                        >
                          {{ t('orgs.resume') }}
                        </button>
                      } @else {
                        <button
                          type="button"
                          (click)="reason = ''; suspending.set(org)"
                          class="btn-danger"
                        >
                          {{ t('orgs.suspend') }}
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-slate-400">
                      {{ t('orgs.empty') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <app-pagination
            [currentPage]="page()"
            [pageSize]="pageSize()"
            [totalElements]="total()"
            [totalPages]="totalPages()"
            (pageChange)="goTo($event)"
            (pageSizeChange)="pageSize.set($event); goTo(0)"
          />
        </app-load-state>
      </div>

      @if (suspending(); as org) {
        <app-dialog
          [heading]="t('orgs.suspend_title', { name: org.name })"
          (closed)="suspending.set(null)"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="suspend(org)" class="space-y-4">
            <p class="text-xs text-slate-400">{{ t('orgs.suspend_hint') }}</p>
            <label class="field-label">
              {{ t('admin.reason_for_customer') }}
              <textarea
                name="reason"
                rows="3"
                required
                minlength="3"
                maxlength="255"
                [(ngModel)]="reason"
                class="field"
              ></textarea>
            </label>
            <div class="flex justify-end gap-3">
              <button
                type="button"
                (click)="suspending.set(null)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ t('btn.cancel') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-danger">
                {{ t('orgs.suspend') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }
    </div>
  `,
})
export class AdminOrganizationsComponent implements OnInit {
  private readonly api = inject(OrganizationAdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly t = inject(TranslationService).t;

  protected readonly organizations = signal<AdminOrganization[]>([]);
  protected readonly suspending = signal<AdminOrganization | null>(null);
  protected readonly onlySuspended = signal(false);
  protected reason = '';
  protected query = '';
  private applied = '';
  protected readonly listLoad = loader();
  protected readonly saving = new Action();
  protected readonly page = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly total = signal(0);
  protected readonly totalPages = signal(1);

  ngOnInit(): void {
    this.load();
  }

  protected find(): void {
    this.applied = this.query.trim();
    this.goTo(0);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected load(): void {
    const page$ = this.api.list(this.page(), this.pageSize(), this.applied, this.onlySuspended());
    this.listLoad.run(page$, ({ data }) => {
      this.organizations.set(data.content);
      this.total.set(data.totalElements);
      this.totalPages.set(data.totalPages);
    });
  }

  protected suspend({ id }: AdminOrganization): void {
    this.saving.run(this.api.suspend(id, this.reason.trim()), {
      next: ({ message }) => {
        this.suspending.set(null);
        this.done(message);
      },
      error: this.failed,
    });
  }

  protected async resume({ id, name }: AdminOrganization): Promise<void> {
    const question = this.t('orgs.confirm_resume', { name });
    if (!(await this.confirm.ask(question, this.t('orgs.resume'), false))) return;
    this.saving.run(this.api.resume(id), {
      next: ({ message }) => this.done(message),
      error: this.failed,
    });
  }

  private done(message: string): void {
    this.toast.success(message);
    this.load();
  }

  private readonly failed = (error: unknown): void =>
    this.toast.failure(error, this.t('common.action_failed'));
}
