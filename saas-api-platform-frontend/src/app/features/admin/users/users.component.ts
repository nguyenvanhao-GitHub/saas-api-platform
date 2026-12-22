import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { UserService } from '../../../core/services/user.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { User } from '../../../core/models';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [
    CardTableDirective,
    FormsModule,
    LoadStateComponent,
    LocalizedDatePipe,
    PaginationComponent,
  ],
  template: `
    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">
          {{ i18n.t('admin.users_title') }}
        </h1>
        <p class="text-sm text-slate-400 mt-1">{{ i18n.t('admin.users_sub') }}</p>
      </div>

      <form (ngSubmit)="search()" class="flex gap-2 max-w-lg">
        <input
          type="search"
          name="search"
          maxlength="100"
          [(ngModel)]="query"
          [placeholder]="i18n.t('admin.search_users')"
          [attr.aria-label]="i18n.t('admin.search_users')"
          class="flex-1 min-w-0 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
        />
        <button
          type="submit"
          class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700"
        >
          {{ i18n.t('admin.search_btn') }}
        </button>
      </form>

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="usersLoad" (retry)="loadUsers()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_name') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_email') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_role') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_status') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_created') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ i18n.t('inv.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (user of users(); track user.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-semibold text-white">{{ user.fullName }}</td>
                    <td class="py-4 px-6 text-slate-300 font-mono">{{ user.email }}</td>
                    <td class="py-4 px-6">
                      <span
                        [class]="
                          user.role === 'ADMIN'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                            : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        "
                        class="px-2.5 py-0.5 rounded-full font-semibold border text-[10px]"
                      >
                        {{ i18n.t('role.' + user.role) }}
                      </span>
                    </td>
                    <td class="py-4 px-6">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                        [class]="
                          user.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        "
                      >
                        {{ i18n.t('account_status.' + user.status) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ user.createdAt | appDate: 'short' }}
                    </td>
                    <td class="py-4 px-6 text-right">
                      @if (user.role !== 'ADMIN') {
                        <button
                          type="button"
                          (click)="toggleLock(user)"
                          [disabled]="saving.busy()"
                          [class]="
                            user.status === 'ACTIVE'
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/20'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                          "
                          class="px-2.5 py-1.5 rounded-lg font-semibold border whitespace-nowrap disabled:opacity-50"
                        >
                          {{ i18n.t(user.status === 'ACTIVE' ? 'admin.lock' : 'admin.unlock') }}
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-slate-400">
                      {{ i18n.t('admin.no_users') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Pagination Controls -->
          <app-pagination
            [currentPage]="page()"
            [pageSize]="pageSize()"
            [totalElements]="totalElements()"
            [totalPages]="totalPages()"
            (pageChange)="onPageChange($event)"
            (pageSizeChange)="onPageSizeChange($event)"
          />
        </app-load-state>
      </div>
    </div>
  `,
})
export class AdminUsersComponent implements OnInit {
  private userService = inject(UserService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  public i18n = inject(TranslationService);

  public users = signal<User[]>([]);
  public page = signal(0);
  public pageSize = signal(10);
  public totalElements = signal(0);
  public totalPages = signal(1);
  protected readonly usersLoad = loader();
  protected readonly saving = new Action();
  public query = '';
  private applied = '';

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.usersLoad.run(
      this.userService.getAllUsers(this.page(), this.pageSize(), this.applied),
      ({ data }) => {
        this.users.set(data.content);
        this.totalElements.set(data.totalElements);
        this.totalPages.set(data.totalPages);
      },
    );
  }

  search(): void {
    this.applied = this.query.trim();
    this.onPageChange(0);
  }

  async toggleLock(user: User): Promise<void> {
    const lock = user.status === 'ACTIVE';
    const question = this.i18n.t(lock ? 'admin.confirm_lock' : 'admin.confirm_unlock', {
      email: user.email,
    });
    const action = this.i18n.t(lock ? 'admin.lock' : 'admin.unlock');
    if (!(await this.confirm.ask(question, action, lock))) return;
    this.saving.run(this.userService.setStatus(user.id, lock ? 'LOCKED' : 'ACTIVE'), {
      next: (res) => {
        this.users.update((list) => list.map((item) => (item.id === user.id ? res.data : item)));
        this.toast.success(res.message);
      },
      error: (err) => this.toast.error(err.error?.detail || this.i18n.t('admin.status_failed')),
    });
  }

  onPageChange(p: number): void {
    this.page.set(p);
    this.loadUsers();
  }

  onPageSizeChange(s: number): void {
    this.pageSize.set(s);
    this.page.set(0);
    this.loadUsers();
  }
}
