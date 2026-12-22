import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { AuthService } from '../../../core/services/auth.service';
import { RealtimeSocketService } from '../../../core/services/realtime-socket.service';
import { SupportTicket, SupportTicketService } from '../../../core/services/support-ticket.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-support-tickets',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedDatePipe,
    PaginationComponent,
  ],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">
            {{ i18n.t('support.title') }}
          </h1>
          <p class="text-sm text-slate-400 mt-1">
            {{ i18n.t('support.subtitle') }}
          </p>
        </div>
        <select
          [(ngModel)]="statusFilter"
          (ngModelChange)="goTo(0)"
          [attr.aria-label]="i18n.t('admin.th_status')"
          class="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-2"
        >
          <option value="ALL">{{ i18n.t('support.all_statuses') }}</option>
          @for (s of statuses; track s) {
            <option [value]="s">{{ statusLabel(s) }}</option>
          }
        </select>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
        @for (s of statuses; track s) {
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div class="text-[11px] font-semibold text-slate-400">{{ statusLabel(s) }}</div>
            <div class="text-2xl font-bold text-white mt-1">
              {{ ticketsLoad.status() === 'ready' ? summary()[s] || 0 : '—' }}
            </div>
          </div>
        }
      </div>

      <div
        *appHasPermission="'ticket:create'"
        class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5"
      >
        <h2 class="text-sm font-bold text-white mb-4">{{ i18n.t('support.create_title') }}</h2>
        <form (ngSubmit)="createTicket()" class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            [(ngModel)]="form.title"
            name="title"
            [attr.aria-label]="i18n.t('support.field_title')"
            required
            [placeholder]="i18n.t('support.title_placeholder')"
            class="md:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <select
            [(ngModel)]="form.priority"
            name="priority"
            [attr.aria-label]="i18n.t('support.field_priority')"
            class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            <option value="URGENT">{{ i18n.t('priority.URGENT') }} (SLA 15m / 2h)</option>
            <option value="HIGH">{{ i18n.t('priority.HIGH') }} (SLA 1h / 4h)</option>
            <option value="MEDIUM">{{ i18n.t('priority.MEDIUM') }} (SLA 4h / 12h)</option>
            <option value="LOW">{{ i18n.t('priority.LOW') }} (SLA 8h / 24h)</option>
          </select>
          <select
            [(ngModel)]="form.category"
            name="category"
            [attr.aria-label]="i18n.t('support.field_category')"
            class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            @for (c of categories; track c) {
              <option [value]="c">{{ categoryLabel(c) }}</option>
            }
          </select>
          <input
            [(ngModel)]="form.description"
            name="description"
            [attr.aria-label]="i18n.t('support.field_desc')"
            required
            [placeholder]="i18n.t('support.desc_placeholder')"
            class="md:col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <div class="md:col-span-3 flex justify-end">
            <button
              type="submit"
              [disabled]="creating.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              {{ i18n.t('support.submit') }}
            </button>
          </div>
        </form>
      </div>

      <app-load-state [of]="ticketsLoad" (retry)="loadTickets()">
        <div class="space-y-3">
          @for (t of tickets(); track t.id) {
            <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono text-xs text-brand-400 font-bold">{{ t.code }}</span>
                    <span class="text-sm font-bold text-white">{{ t.title }}</span>
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      [ngClass]="
                        t.slaBreached
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      "
                    >
                      {{ t.slaBreached ? i18n.t('support.breached') : i18n.t('support.on_track') }}
                    </span>
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-amber-300"
                    >
                      {{ i18n.t('priority.' + t.priority) }}
                    </span>
                  </div>
                  <p class="text-xs text-slate-400 mt-1">{{ t.description }}</p>
                  <div class="text-[11px] text-slate-500 mt-1">
                    {{
                      i18n.t('support.meta', {
                        category: categoryLabel(t.category),
                        due: (t.slaResolutionDueAt | appDate: 'short') ?? '',
                      })
                    }}
                  </div>
                </div>
                @if (isStaff()) {
                  <select
                    [ngModel]="t.status"
                    (ngModelChange)="transition(t.id, $event)"
                    [disabled]="changing.busy()"
                    [attr.aria-label]="i18n.t('support.status_label', { code: t.code })"
                    class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                  >
                    @for (s of statuses; track s) {
                      <option [value]="s">{{ statusLabel(s) }}</option>
                    }
                  </select>
                } @else {
                  <span
                    data-testid="ticket-status"
                    class="shrink-0 px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200"
                  >
                    {{ statusLabel(t.status) }}
                  </span>
                }
              </div>
              @if (t.comments?.length) {
                <div class="border-t border-slate-800 pt-2 space-y-1.5">
                  @for (c of t.comments; track c.id) {
                    <div
                      class="text-xs text-slate-300 rounded-lg px-3 py-2"
                      [ngClass]="
                        c.isInternal
                          ? 'bg-amber-500/10 border border-amber-500/30'
                          : 'bg-slate-950/70'
                      "
                    >
                      @if (c.isInternal) {
                        <span
                          class="mr-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-semibold text-amber-300"
                          >{{ i18n.t('support.internal') }}</span
                        >
                      }
                      <span class="font-semibold text-brand-400">{{ c.authorEmail }}</span>:
                      {{ c.body }}
                    </div>
                  }
                </div>
              }
              <div *appHasPermission="'ticket:comment'" class="flex items-center gap-2 pt-1">
                <input
                  [(ngModel)]="commentDrafts[t.id]"
                  [placeholder]="i18n.t('support.reply_placeholder')"
                  [attr.aria-label]="i18n.t('support.reply_label', { code: t.code })"
                  class="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
                />
                @if (isStaff()) {
                  <label class="flex items-center gap-1.5 text-xs text-amber-300">
                    <input type="checkbox" [(ngModel)]="internalDrafts[t.id]" />
                    {{ i18n.t('support.internal') }}
                  </label>
                }
                <button
                  (click)="postComment(t.id)"
                  [disabled]="replying.busy()"
                  class="disabled:opacity-50 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  {{ i18n.t('support.send') }}
                </button>
              </div>
            </div>
          }

          @if (tickets().length === 0) {
            <div class="text-center text-xs text-slate-500 py-8">
              {{ i18n.t('support.empty') }}
            </div>
          } @else {
            <app-pagination
              [currentPage]="page()"
              [pageSize]="pageSize()"
              [totalElements]="total()"
              [totalPages]="totalPages()"
              (pageChange)="goTo($event)"
              (pageSizeChange)="pageSize.set($event); goTo(0)"
            />
          }
        </div>
      </app-load-state>
    </div>
  `,
})
export class SupportTicketsComponent implements OnInit, OnDestroy {
  protected readonly i18n = inject(TranslationService);
  private service = inject(SupportTicketService);
  private realtime = inject(RealtimeSocketService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  /** Support staff move tickets along and see internal notes; customers do neither. */
  readonly isStaff = computed(() => this.auth.can('ticket:transition'));

  statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'];
  private readonly statusKeys: Record<string, string> = {
    OPEN: 'support.status_open',
    IN_PROGRESS: 'support.status_in_progress',
    WAITING_CUSTOMER: 'support.status_waiting',
    RESOLVED: 'support.status_resolved',
    CLOSED: 'support.status_closed',
  };
  statusFilter = 'ALL';
  readonly categories = ['API_GATEWAY', 'BILLING', 'ACCOUNT', 'OTHER'];
  protected readonly ticketsLoad = loader();
  protected readonly creating = new Action();
  protected readonly changing = new Action();
  protected readonly replying = new Action();
  tickets = signal<SupportTicket[]>([]);
  summary = signal<Record<string, number>>({});
  page = signal(0);
  pageSize = signal(10);
  total = signal(0);
  totalPages = signal(1);
  commentDrafts: Record<string, string> = {};
  internalDrafts: Record<string, boolean> = {};
  form = {
    title: '',
    description: '',
    category: 'API_GATEWAY',
    priority: 'HIGH',
  };

  private sub?: Subscription;

  ngOnInit() {
    this.loadTickets();
    this.realtime.connect();
    this.sub = this.realtime.notification$.subscribe(() => this.loadTickets());
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  statusLabel(status: string): string {
    return this.statusKeys[status] ? this.i18n.t(this.statusKeys[status]) : status;
  }

  /** Older tickets carry whatever the customer typed; that is shown as it is. */
  categoryLabel(category: string): string {
    return this.categories.includes(category)
      ? this.i18n.t('ticket_category.' + category)
      : category;
  }

  goTo(page: number) {
    this.page.set(page);
    this.loadTickets();
  }

  loadTickets() {
    this.ticketsLoad.run(
      this.service.list(this.statusFilter, this.page(), this.pageSize()),
      ({ data }) => {
        // The last ticket of the last page has moved to another status.
        if (data.content.length === 0 && this.page() > 0) return this.goTo(this.page() - 1);
        this.tickets.set(data.content);
        this.summary.set(data.summary);
        this.total.set(data.totalElements);
        this.totalPages.set(data.totalPages);
      },
    );
  }

  createTicket() {
    if (!this.form.title.trim() || !this.form.description.trim()) return;
    this.creating.run(this.service.create(this.form), {
      next: (res) => {
        this.toast.success(res.message || this.i18n.t('support.created'));
        this.form = { title: '', description: '', category: 'API_GATEWAY', priority: 'HIGH' };
        this.goTo(0);
      },
      error: (err) => this.toast.error(err?.error?.message || this.i18n.t('support.create_failed')),
    });
  }

  transition(id: string, nextStatus: string) {
    this.changing.run(this.service.transition(id, nextStatus), {
      next: (res) => {
        this.toast.success(res.message || this.i18n.t('support.status_updated'));
        this.loadTickets();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || this.i18n.t('support.transition_failed'));
        this.loadTickets();
      },
    });
  }

  postComment(id: string) {
    const body = (this.commentDrafts[id] || '').trim();
    if (!body) return;
    this.replying.run(this.service.addComment(id, body, this.internalDrafts[id] ?? false), {
      next: () => {
        this.commentDrafts[id] = '';
        this.internalDrafts[id] = false;
        this.loadTickets();
      },
      error: (err) => this.toast.error(err?.error?.message || this.i18n.t('support.reply_failed')),
    });
  }
}
