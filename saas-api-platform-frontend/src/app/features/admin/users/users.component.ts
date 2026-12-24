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
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">
          {{ i18n.t('admin.users_title') }}
        </h1>
        <p class="text-sm text-muted mt-1">{{ i18n.t('admin.users_sub') }}</p>
      </div>

      <form (ngSubmit)="search()" class="flex gap-2 max-w-lg">
        <input
          type="search"
          name="search"
          maxlength="100"
          [(ngModel)]="query"
          [placeholder]="i18n.t('admin.search_users')"
          [attr.aria-label]="i18n.t('admin.search_users')"
          class="field flex-1 min-w-0"
        />
        <button type="submit" class="btn-plain">
          {{ i18n.t('admin.search_btn') }}
        </button>
      </form>

      <div class="panel rounded-2xl overflow-hidden">
        <app-load-state [of]="usersLoad" (retry)="loadUsers()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-soft border-b border-line text-muted uppercase tracking-wider font-semibold"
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
              <tbody class="divide-y divide-line">
                @for (user of users(); track user.id) {
                  <tr class="hover:bg-soft transition-all">
                    <td class="py-4 px-6 font-semibold text-ink">{{ user.fullName }}</td>
                    <td class="py-4 px-6 text-body font-mono">{{ user.email }}</td>
                    <td class="py-4 px-6">
                      <span
                        [class]="
                          user.role === 'ADMIN'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-brand-50 text-brand-700 border-brand-200'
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
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        "
                      >
                        {{ i18n.t('account_status.' + user.status) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-muted">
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
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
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
                    <td colspan="6" class="text-center py-10 text-muted">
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
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('admin.status_failed')),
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
