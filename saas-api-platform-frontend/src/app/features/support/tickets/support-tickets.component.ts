import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgModel } from '@angular/forms';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { CreateTicketDto, SupportTicket, TicketPriority, TicketStatus } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { RealtimeSocketService } from '../../../core/services/realtime-socket.service';
import { SupportTicketService } from '../../../core/services/support-ticket.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

const emptyForm = (): Required<CreateTicketDto> => ({
  title: '',
  description: '',
  category: 'API_GATEWAY',
  priority: 'MEDIUM',
});

@Component({
  selector: 'app-support-tickets',
  standalone: true,
  imports: [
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
        <form
          ngNativeValidate
          (ngSubmit)="createTicket()"
          class="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <label class="field-label md:col-span-2">
            {{ i18n.t('support.field_title') }}
            <input
              [(ngModel)]="form.title"
              name="title"
              required
              maxlength="200"
              [placeholder]="i18n.t('support.title_placeholder')"
              class="field"
            />
          </label>
          <label class="field-label">
            {{ i18n.t('support.field_category') }}
            <select [(ngModel)]="form.category" name="category" class="field">
              @for (c of categories; track c) {
                <option [value]="c">{{ categoryLabel(c) }}</option>
              }
            </select>
          </label>
          <label class="field-label">
            {{ i18n.t('support.field_priority') }}
            <select [(ngModel)]="form.priority" name="priority" class="field">
              @for (p of priorities; track p) {
                <option [value]="p">{{ i18n.t('priority.' + p) }}</option>
              }
            </select>
            <span class="block font-normal text-slate-400">{{
              i18n.t('support.sla.' + form.priority)
            }}</span>
          </label>
          <label class="field-label md:col-span-2">
            {{ i18n.t('support.field_desc') }}
            <textarea
              [(ngModel)]="form.description"
              name="description"
              required
              rows="4"
              maxlength="10000"
              [placeholder]="i18n.t('support.desc_placeholder')"
              class="field"
            ></textarea>
          </label>
          <div class="md:col-span-2 flex justify-end">
            <button type="submit" [disabled]="creating.busy()" class="btn-main">
              {{ i18n.t('support.submit') }}
            </button>
          </div>
        </form>
      </div>

      <app-load-state [of]="ticketsLoad" (retry)="loadTickets()">
        <div class="space-y-3">
          @for (t of tickets(); track t.id) {
            <article class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono text-xs text-brand-400 font-bold">{{ t.code }}</span>
                    <h2 class="text-sm font-bold text-white break-words min-w-0">{{ t.title }}</h2>
                    <span
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      [class]="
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
                  <p class="text-xs text-slate-300 mt-2 whitespace-pre-wrap break-words">
                    {{ t.description }}
                  </p>
                  <p class="text-[11px] text-slate-400 mt-2">
                    {{
                      i18n.t('support.opened', {
                        category: categoryLabel(t.category),
                        date: (t.createdAt | appDate: 'short') ?? '',
                        email: t.requesterEmail,
                      })
                    }}
                    @if (isStaff() && t.organizationName) {
                      · {{ t.organizationName }}
                    }
                  </p>
                  @if (t.status === 'WAITING_CUSTOMER') {
                    <p class="text-[11px] text-slate-400">{{ i18n.t('support.clock_stopped') }}</p>
                  } @else if (t.status !== 'RESOLVED' && t.status !== 'CLOSED') {
                    <p class="text-[11px] text-slate-400">
                      {{
                        i18n.t('support.due', {
                          date: (t.slaResolutionDueAt | appDate: 'short') ?? '',
                        })
                      }}
                    </p>
                  }
                </div>
                @if (isStaff()) {
                  <div class="shrink-0 flex flex-col sm:items-end gap-2">
                    <select
                      #menu="ngModel"
                      [ngModel]="t.status"
                      (ngModelChange)="transition(t, $event, menu)"
                      [disabled]="changing.busy()"
                      [attr.aria-label]="i18n.t('support.status_label', { code: t.code })"
                      class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                    >
                      <option [value]="t.status">{{ statusLabel(t.status) }}</option>
                      @for (s of t.nextStatuses; track s) {
                        <option [value]="s">{{ statusLabel(s) }}</option>
                      }
                    </select>
                    <span class="text-[11px] text-slate-400">
                      {{
                        t.assigneeEmail
                          ? i18n.t('support.assignee', { email: t.assigneeEmail })
                          : i18n.t('support.unassigned')
                      }}
                    </span>
                    @if (t.assigneeEmail !== ownEmail()) {
                      <button
                        type="button"
                        (click)="takeOver(t)"
                        [disabled]="changing.busy()"
                        class="btn-quiet"
                      >
                        {{ i18n.t('support.take_over') }}
                      </button>
                    }
                  </div>
                } @else {
                  <span
                    data-testid="ticket-status"
                    class="shrink-0 self-start px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200"
                  >
                    {{ statusLabel(t.status) }}
                  </span>
                }
              </div>
              @if (t.comments.length) {
                <ul class="border-t border-slate-800 pt-3 space-y-2">
                  @for (c of t.comments; track c.id) {
                    <li
                      class="text-xs text-slate-300 rounded-lg px-3 py-2"
                      [class]="
                        c.isInternal
                          ? 'bg-amber-500/10 border border-amber-500/30'
                          : 'bg-slate-950/70'
                      "
                    >
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span class="font-semibold text-brand-400 break-all">{{
                          c.authorEmail || i18n.t('support.team')
                        }}</span>
                        @if (c.fromStaff && c.authorEmail) {
                          <span class="text-[10px] font-semibold text-slate-400">{{
                            i18n.t('support.team')
                          }}</span>
                        }
                        @if (c.isInternal) {
                          <span
                            class="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-semibold text-amber-300"
                            >{{ i18n.t('support.internal') }}</span
                          >
                        }
                        <time class="text-[11px] text-slate-400">{{
                          c.createdAt | appDate: 'short'
                        }}</time>
                      </div>
                      <p class="mt-1 whitespace-pre-wrap break-words">{{ c.body }}</p>
                    </li>
                  }
                </ul>
              }
              <form
                *appHasPermission="'ticket:comment'"
                ngNativeValidate
                (ngSubmit)="postComment(t.id)"
                class="space-y-2 pt-1"
              >
                <textarea
                  [(ngModel)]="commentDrafts[t.id]"
                  name="reply"
                  required
                  rows="2"
                  maxlength="5000"
                  [placeholder]="i18n.t('support.reply_placeholder')"
                  [attr.aria-label]="i18n.t('support.reply_label', { code: t.code })"
                  class="field"
                ></textarea>
                <div class="flex flex-wrap items-center justify-end gap-3">
                  @if (isStaff()) {
                    <label class="flex items-center gap-1.5 text-xs text-amber-300">
                      <input type="checkbox" name="internal" [(ngModel)]="internalDrafts[t.id]" />
                      {{ i18n.t('support.internal') }}
                    </label>
                  } @else if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
                    <span class="flex-1 text-[11px] text-slate-400">{{
                      i18n.t('support.reopens')
                    }}</span>
                  }
                  <button type="submit" [disabled]="replying.busy()" class="btn-plain">
                    {{ i18n.t('support.send') }}
                  </button>
                </div>
              </form>
            </article>
          }

          @if (tickets().length === 0) {
            <div class="text-center text-xs text-slate-400 py-8">
              {{ i18n.t(statusFilter === 'ALL' ? 'support.empty' : 'support.none_match') }}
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
export class SupportTicketsComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private readonly service = inject(SupportTicketService);
  private readonly realtime = inject(RealtimeSocketService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  /** Support staff move tickets along and see internal notes; customers do neither. */
  protected readonly isStaff = computed(() => this.auth.can('ticket:transition'));
  protected readonly ownEmail = computed(() => this.auth.currentUser()?.email);

  protected readonly statuses: TicketStatus[] = [
    'OPEN',
    'IN_PROGRESS',
    'WAITING_CUSTOMER',
    'RESOLVED',
    'CLOSED',
  ];
  private readonly statusKeys: Record<TicketStatus, string> = {
    OPEN: 'support.status_open',
    IN_PROGRESS: 'support.status_in_progress',
    WAITING_CUSTOMER: 'support.status_waiting',
    RESOLVED: 'support.status_resolved',
    CLOSED: 'support.status_closed',
  };
  protected readonly priorities: TicketPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
  protected readonly categories = ['API_GATEWAY', 'BILLING', 'ACCOUNT', 'OTHER'];
  protected statusFilter: TicketStatus | 'ALL' = 'ALL';
  protected readonly ticketsLoad = loader();
  protected readonly creating = new Action();
  protected readonly changing = new Action();
  protected readonly replying = new Action();
  protected readonly tickets = signal<SupportTicket[]>([]);
  protected readonly summary = signal<Record<string, number>>({});
  readonly page = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly total = signal(0);
  protected readonly totalPages = signal(1);
  commentDrafts: Record<string, string> = {};
  protected internalDrafts: Record<string, boolean> = {};
  form = emptyForm();

  constructor() {
    this.realtime.notification$.pipe(takeUntilDestroyed()).subscribe(() => this.loadTickets());
  }

  ngOnInit(): void {
    this.loadTickets();
    this.realtime.connect();
  }

  protected statusLabel(status: TicketStatus): string {
    return this.i18n.t(this.statusKeys[status]);
  }

  /** Older tickets carry whatever the customer typed; that is shown as it is. */
  protected categoryLabel(category: string): string {
    return this.categories.includes(category)
      ? this.i18n.t('ticket_category.' + category)
      : category;
  }

  goTo(page: number): void {
    this.page.set(page);
    this.loadTickets();
  }

  protected loadTickets(): void {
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

  createTicket(): void {
    this.creating.run(this.service.create(this.form), {
      next: () => {
        this.toast.success(this.i18n.t('support.created'));
        this.form = emptyForm();
        // A filter on another status would hide the new ticket.
        this.statusFilter = 'ALL';
        this.goTo(0);
      },
      error: this.failed('support.create_failed'),
    });
  }

  protected transition(ticket: SupportTicket, status: TicketStatus, menu: NgModel): void {
    const failed = this.failed('support.transition_failed');
    this.changing.run(this.service.transition(ticket.id, status), {
      next: () => {
        this.toast.success(this.i18n.t('support.status_updated'));
        this.loadTickets();
      },
      error: (error: unknown) => {
        menu.control.setValue(ticket.status, { emitViewToModelChange: false });
        failed(error);
        this.loadTickets();
      },
    });
  }

  protected takeOver({ id, status }: SupportTicket): void {
    this.changing.run(this.service.transition(id, status, this.ownEmail()), {
      next: () => {
        this.toast.success(this.i18n.t('support.taken_over'));
        this.loadTickets();
      },
      error: this.failed('common.action_failed'),
    });
  }

  postComment(id: string): void {
    const body = (this.commentDrafts[id] ?? '').trim();
    if (!body) return;
    this.replying.run(this.service.addComment(id, body, this.internalDrafts[id] ?? false), {
      next: () => {
        this.commentDrafts[id] = '';
        this.internalDrafts[id] = false;
        this.loadTickets();
      },
      error: this.failed('support.reply_failed'),
    });
  }

  private failed(message: string): (error: unknown) => void {
    return (error) => this.toast.failure(error, this.i18n.t(message));
  }
}
