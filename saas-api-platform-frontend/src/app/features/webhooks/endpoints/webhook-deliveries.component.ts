import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { FailedDelivery, WebhookDeliveryLog, WebhookEndpoint } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LocalizedNumberPipe } from '../../../core/pipes/localized-number.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { WebhookService } from '../../../core/services/webhook.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

type Tab = 'attempts' | 'failed';

/** What was sent to one endpoint, and the events that never arrived, which can be sent again. */
@Component({
  selector: 'app-webhook-deliveries',
  standalone: true,
  imports: [DialogComponent, LoadStateComponent, LocalizedDatePipe, LocalizedNumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog [heading]="t('wh.logs_modal_title')" (closed)="closed.emit()" width="56rem">
      <p class="text-xs text-slate-400 font-mono break-all">{{ endpoint().targetUrl }}</p>
      <div class="flex gap-2" role="tablist">
        @for (item of tabs; track item) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === item"
            (click)="open(item)"
            [class]="tab() === item ? 'btn-main' : 'btn-plain'"
          >
            {{ t('wh.tab_' + item) }}
          </button>
        }
      </div>

      <app-load-state [of]="listLoad" (retry)="load()">
        @if (tab() === 'attempts') {
          <p class="text-xs text-slate-400 mb-4">{{ t('wh.logs_hint') }}</p>
          <div class="space-y-4">
            @for (log of attempts(); track log.id) {
              <div class="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <span
                      [class]="
                        log.success
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      "
                      class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border"
                    >
                      {{ log.responseStatus ? 'HTTP ' + log.responseStatus : t('wh.no_answer') }}
                    </span>
                    <span class="font-mono font-bold text-white">{{ log.eventType }}</span>
                    <span
                      class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]"
                    >
                      {{ log.latencyMs | appNumber }} ms
                    </span>
                    @if (log.retryCount) {
                      <span
                        class="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px]"
                      >
                        {{ t('wh.retry_no', { n: log.retryCount }) }}
                      </span>
                    }
                  </div>
                  <span class="text-[11px] text-slate-400">{{
                    log.createdAt | appDate: 'medium'
                  }}</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div class="space-y-1 min-w-0">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {{ t('wh.th_payload') }}
                    </div>
                    <pre
                      class="p-3 rounded-lg bg-black/60 border border-slate-800 font-mono text-[11px] text-emerald-400 overflow-auto max-h-36 whitespace-pre-wrap break-words"
                      >{{ log.payload }}</pre>
                  </div>
                  <div class="space-y-1 min-w-0">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {{ t('wh.th_response') }}
                    </div>
                    <pre
                      class="p-3 rounded-lg bg-black/60 border border-slate-800 font-mono text-[11px] text-slate-300 overflow-auto max-h-36 whitespace-pre-wrap break-words"
                      >{{ log.responseBody || t('wh.empty_body') }}</pre>
                  </div>
                </div>
              </div>
            } @empty {
              <p class="text-center py-12 text-xs text-slate-400">{{ t('wh.no_logs') }}</p>
            }
          </div>
        } @else {
          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <p class="text-xs text-slate-400 flex-1 min-w-[12rem]">{{ t('wh.failed_hint') }}</p>
            @if (canReplay() && failed().length > 1) {
              <button
                type="button"
                (click)="replay()"
                [disabled]="sending.busy()"
                class="btn-quiet"
              >
                {{ t('wh.replay_all') }}
              </button>
            }
          </div>
          <ul class="space-y-2">
            @for (event of failed(); track event.id) {
              <li
                class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs"
              >
                <span>
                  <span class="font-mono font-bold text-white">{{ event.eventType }}</span>
                  <span class="block text-slate-400 mt-0.5">
                    {{
                      t('wh.failed_meta', {
                        date: (event.createdAt | appDate: 'medium') ?? '',
                        n: event.attempts,
                      })
                    }}
                  </span>
                </span>
                @if (canReplay()) {
                  <button
                    type="button"
                    (click)="replay(event.id)"
                    [disabled]="sending.busy()"
                    class="btn-quiet"
                  >
                    {{ t('wh.replay') }}
                  </button>
                }
              </li>
            } @empty {
              <li class="text-center py-12 text-xs text-slate-400">{{ t('wh.no_failed') }}</li>
            }
          </ul>
        }
      </app-load-state>
    </app-dialog>
  `,
})
export class WebhookDeliveriesComponent implements OnInit {
  private readonly webhooks = inject(WebhookService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly t = inject(TranslationService).t;

  readonly endpoint = input.required<WebhookEndpoint>();
  readonly closed = output<void>();
  /** The number of failed events on the page behind is no longer right. */
  readonly replayed = output<void>();

  protected readonly tabs: Tab[] = ['attempts', 'failed'];
  protected readonly tab = signal<Tab>('attempts');
  protected readonly attempts = signal<WebhookDeliveryLog[]>([]);
  protected readonly failed = signal<FailedDelivery[]>([]);
  protected readonly listLoad = loader();
  protected readonly sending = new Action();
  protected readonly canReplay = computed(() => this.auth.can('webhook:write'));

  ngOnInit(): void {
    if (this.endpoint().failedEvents > 0) this.tab.set('failed');
    this.load();
  }

  protected open(tab: Tab): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    this.listLoad.reset();
    this.load();
  }

  protected load(): void {
    const { id } = this.endpoint();
    if (this.tab() === 'failed') {
      this.listLoad.run(this.webhooks.getFailed(id), ({ data }) => this.failed.set(data));
    } else {
      this.listLoad.run(this.webhooks.getDeliveryLogs(id), ({ data }) => this.attempts.set(data));
    }
  }

  protected replay(eventId?: string): void {
    this.sending.run(this.webhooks.replay(this.endpoint().id, eventId), {
      next: () => {
        this.toast.success(this.t('wh.replayed'));
        this.load();
        this.replayed.emit();
      },
      error: (error: unknown) => this.toast.failure(error, this.t('wh.replay_failed')),
    });
  }
}
