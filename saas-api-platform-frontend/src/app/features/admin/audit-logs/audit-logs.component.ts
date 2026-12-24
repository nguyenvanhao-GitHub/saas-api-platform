import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AuditScope, AuditService } from '../../../core/services/audit.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AUDIT_ACTIONS, AuditLog } from '../../../core/models';
import { PaginationComponent } from '../../../core/components/pagination.component';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { loader } from '../../../core/utils/loader';

/** Who did what: in the active organization, or on the whole platform. */
@Component({
  selector: 'app-audit-logs',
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
          {{ i18n.t(scope() === 'org' ? 'nav.activity' : 'admin.audit_title') }}
        </h1>
        <p class="text-sm text-slate-400 mt-1">
          {{ i18n.t(scope() === 'org' ? 'activity.subtitle' : 'admin.audit_sub') }}
        </p>
      </div>

      <form (ngSubmit)="search()" class="flex flex-col sm:flex-row gap-2 max-w-3xl">
        <select
          name="action"
          [(ngModel)]="action"
          (ngModelChange)="search()"
          [attr.aria-label]="i18n.t('admin.th_action')"
          data-testid="action-filter"
          class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs"
        >
          <option value="">{{ i18n.t('admin.all_actions') }}</option>
          @for (item of actions(); track item.code) {
            <option [value]="item.code">{{ item.label }}</option>
          }
        </select>
        <div class="flex flex-1 gap-2">
          <input
            type="search"
            name="search"
            maxlength="100"
            [(ngModel)]="query"
            [placeholder]="i18n.t('admin.search_logs')"
            [attr.aria-label]="i18n.t('admin.search_logs')"
            class="flex-1 min-w-0 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700"
          >
            {{ i18n.t('admin.search_btn') }}
          </button>
        </div>
      </form>

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="logsLoad" (retry)="loadLogs()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_time') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_account') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_action') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_target') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_ip') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_detail') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60 font-mono">
                @if (logs().length === 0) {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-slate-400 font-sans">
                      {{ i18n.t(filtered() ? 'admin.no_logs_found' : 'admin.no_logs') }}
                    </td>
                  </tr>
                }
                @for (log of logs(); track log.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 text-slate-400 font-sans">
                      {{ log.createdAt | appDate: 'medium' }}
                    </td>
                    <td class="py-4 px-6 text-white font-semibold">
                      {{ log.userEmail || i18n.t('activity.platform') }}
                    </td>
                    <td class="py-4 px-6">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      >
                        {{ text('audit_action', log.action) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-slate-300">
                      {{ text('audit_resource', log.resourceType) }}
                    </td>
                    <td class="py-4 px-6 text-slate-400">{{ log.clientIp || '—' }}</td>
                    <td
                      class="py-4 px-6 text-slate-300 font-sans text-xs max-w-xs truncate"
                      [title]="log.description ?? ''"
                    >
                      {{ log.description || '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Pagination Bar -->
          <app-pagination
            [currentPage]="currentPage()"
            [totalPages]="totalPages()"
            [pageSize]="pageSize()"
            [totalElements]="totalElements()"
            (pageChange)="onPageChange($event)"
            (pageSizeChange)="onSizeChange($event)"
          />
        </app-load-state>
      </div>
    </div>
  `,
})
export class AuditLogsComponent implements OnInit {
  private auditService = inject(AuditService);
  public i18n = inject(TranslationService);

  /** Bound from the route's `data.scope`. */
  readonly scope = input<AuditScope>('org');
  public logs = signal<AuditLog[]>([]);
  public currentPage = signal(0);
  public pageSize = signal(10);
  public totalPages = signal(0);
  public totalElements = signal(0);
  protected readonly logsLoad = loader();
  public action = '';
  public query = '';
  private applied = { action: '', search: '' };
  protected readonly filtered = signal(false);

  /** In the order of the texts, which differs per language. */
  protected readonly actions = computed(() =>
    AUDIT_ACTIONS.map((code) => ({ code, label: this.text('audit_action', code) })).sort((a, b) =>
      a.label.localeCompare(b.label, this.i18n.currentLang()),
    ),
  );

  ngOnInit(): void {
    this.loadLogs();
  }

  loadLogs(): void {
    const { action, search } = this.applied;
    const page$ = this.auditService.getLogs(
      this.scope(),
      this.currentPage(),
      this.pageSize(),
      action,
      search,
    );
    this.logsLoad.run(page$, ({ data }) => {
      this.logs.set(data.content);
      this.totalPages.set(data.totalPages);
      this.totalElements.set(data.totalElements);
      this.filtered.set(!!action || !!search);
    });
  }

  search(): void {
    this.applied = { action: this.action, search: this.query.trim() };
    this.onPageChange(0);
  }

  /** The text of a code, or the code itself when an old record has one nobody writes any more. */
  text(group: string, code: string): string {
    const key = `${group}.${code}`;
    const text = this.i18n.t(key);
    return text === key ? code : text;
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadLogs();
  }

  onSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(0);
    this.loadLogs();
  }
}
