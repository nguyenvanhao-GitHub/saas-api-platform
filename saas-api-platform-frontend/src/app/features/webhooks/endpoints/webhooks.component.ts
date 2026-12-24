import { Component, inject, OnInit, signal } from '@angular/core';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { WebhookEndpoint, WebhookWithSecret } from '../../../core/models';
import { LocalizedNumberPipe } from '../../../core/pipes/localized-number.pipe';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { WebhookService } from '../../../core/services/webhook.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';
import { WebhookDeliveriesComponent } from './webhook-deliveries.component';
import { WebhookForm, WebhookFormComponent } from './webhook-form.component';
import { WebhookSecretDialogComponent } from './webhook-secret-dialog.component';

@Component({
  selector: 'app-webhooks',
  standalone: true,
  imports: [
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedNumberPipe,
    WebhookDeliveriesComponent,
    WebhookFormComponent,
    WebhookSecretDialogComponent,
  ],
  template: `
    <div class="space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('wh.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">{{ t('wh.subtitle') }}</p>
        </div>

        <button
          *appHasPermission="'webhook:write'"
          type="button"
          (click)="editing.set(null); formOpen.set(true)"
          class="btn-main shrink-0 whitespace-nowrap"
        >
          {{ t('wh.register_btn') }}
        </button>
      </div>

      @if (formOpen()) {
        <app-webhook-form
          [endpoint]="editing()"
          [busy]="saving.busy()"
          (saved)="save($event)"
          (closed)="formOpen.set(false)"
        />
      }

      <app-load-state [of]="endpointsLoad" (retry)="loadEndpoints()">
        <div class="space-y-4">
          @for (ep of endpoints(); track ep.id) {
            <div
              class="glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-3">
                  <span
                    class="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                    [class]="
                      ep.status === 'ACTIVE'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-slate-500/10 text-slate-300 border-slate-500/20'
                    "
                  >
                    {{ t('webhook_status.' + ep.status) }}
                  </span>
                  <span class="font-mono text-sm font-bold text-white break-all">{{
                    ep.targetUrl
                  }}</span>
                </div>
                <p class="text-xs text-slate-400 mt-1.5 font-mono">
                  {{ t('wh.secret_label') }}
                  <span
                    class="text-brand-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800"
                    >{{ ep.secretPreview }}</span
                  >
                </p>
                <div class="flex flex-wrap gap-1.5 mt-2">
                  @for (event of ep.events.split(','); track event) {
                    <span
                      class="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-mono text-slate-300"
                    >
                      {{ event === '*' ? t('wh.every_event') : event }}
                    </span>
                  }
                </div>
                @if (ep.failedEvents > 0) {
                  <button
                    type="button"
                    (click)="inspected.set(ep)"
                    class="mt-3 text-left text-xs font-semibold text-rose-300 hover:underline"
                  >
                    {{ t('wh.failed_count', { n: (ep.failedEvents | appNumber) }) }}
                  </button>
                }
              </div>
              <div class="flex flex-wrap items-center gap-2 xl:shrink-0">
                <button type="button" (click)="inspected.set(ep)" class="btn-quiet">
                  {{ t('wh.inspect_logs') }}
                </button>
                <ng-container *appHasPermission="'webhook:write'">
                  <button
                    type="button"
                    (click)="testPing(ep.id)"
                    [disabled]="changing.busy()"
                    class="btn-quiet"
                  >
                    {{ t('wh.ping_btn') }}
                  </button>
                  <button
                    type="button"
                    (click)="editing.set(ep); formOpen.set(true)"
                    class="btn-quiet"
                  >
                    {{ t('common.edit') }}
                  </button>
                  <button
                    type="button"
                    (click)="toggle(ep)"
                    [disabled]="changing.busy()"
                    class="btn-quiet"
                  >
                    {{ t(ep.status === 'ACTIVE' ? 'common.pause' : 'common.enable') }}
                  </button>
                  <button
                    type="button"
                    (click)="rotateSecret(ep)"
                    [disabled]="changing.busy()"
                    class="btn-quiet"
                  >
                    {{ t('wh.rotate_btn') }}
                  </button>
                  <button
                    type="button"
                    (click)="deleteEndpoint(ep)"
                    [disabled]="changing.busy()"
                    class="btn-danger"
                  >
                    {{ t('btn.delete') }}
                  </button>
                </ng-container>
              </div>
            </div>
          } @empty {
            <div
              class="glass-panel p-12 text-center rounded-2xl border border-slate-800 text-slate-400 text-xs"
            >
              {{ t('wh.empty') }}
            </div>
          }
        </div>
      </app-load-state>

      @if (revealed(); as hook) {
        <app-webhook-secret-dialog [hook]="hook" (closed)="revealed.set(null)" />
      }
      @if (inspected(); as endpoint) {
        <app-webhook-deliveries
          [endpoint]="endpoint"
          (replayed)="loadEndpoints()"
          (closed)="inspected.set(null)"
        />
      }
    </div>
  `,
})
export class WebhooksComponent implements OnInit {
  private readonly webhookService = inject(WebhookService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly t = inject(TranslationService).t;

  protected readonly endpoints = signal<WebhookEndpoint[]>([]);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<WebhookEndpoint | null>(null);
  protected readonly inspected = signal<WebhookEndpoint | null>(null);
  protected readonly revealed = signal<WebhookWithSecret | null>(null);
  protected readonly endpointsLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  ngOnInit(): void {
    this.loadEndpoints();
  }

  protected loadEndpoints(): void {
    this.endpointsLoad.run(this.webhookService.getMyEndpoints(), (res) =>
      this.endpoints.set(res.data),
    );
  }

  save(form: WebhookForm): void {
    const endpoint = this.editing();
    if (endpoint) {
      this.saving.run(this.webhookService.updateEndpoint(endpoint.id, form), {
        next: () => this.done('wh.updated'),
        error: this.failed('wh.update_failed'),
      });
      return;
    }
    this.saving.run(this.webhookService.registerEndpoint(form), {
      next: ({ data }) => {
        this.revealed.set(data);
        this.done('wh.created');
      },
      error: this.failed('wh.create_failed'),
    });
  }

  protected toggle({ id, status }: WebhookEndpoint): void {
    const isActive = status !== 'ACTIVE';
    this.changing.run(this.webhookService.updateEndpoint(id, { isActive }), {
      next: () => this.done(isActive ? 'wh.resumed' : 'wh.paused'),
      error: this.failed('common.action_failed'),
    });
  }

  /** The API answers 200 also when the endpoint did not take the ping. */
  protected testPing(id: string): void {
    this.changing.run(this.webhookService.testEndpoint(id), {
      next: ({ data: { success, responseStatus } }) => {
        if (success) this.toast.success(this.t('wh.ping_sent'));
        else if (responseStatus) {
          this.toast.error(this.t('wh.ping_refused', { status: responseStatus }));
        } else this.toast.error(this.t('wh.ping_unreachable'));
      },
      error: this.failed('wh.ping_failed'),
    });
  }

  protected async rotateSecret({ id }: WebhookEndpoint): Promise<void> {
    if (!(await this.confirm.ask(this.t('wh.rotate_confirm'), this.t('wh.rotate_btn')))) return;
    this.changing.run(this.webhookService.rotateSecret(id), {
      next: ({ data }) => {
        this.revealed.set(data);
        this.loadEndpoints();
      },
      error: this.failed('wh.rotate_failed'),
    });
  }

  protected async deleteEndpoint({ id, targetUrl }: WebhookEndpoint): Promise<void> {
    const question = this.t('wh.confirm_delete', { url: targetUrl });
    if (!(await this.confirm.ask(question, this.t('btn.delete')))) return;
    this.changing.run(this.webhookService.deleteEndpoint(id), {
      next: () => this.done('wh.deleted'),
      error: this.failed('wh.delete_failed'),
    });
  }

  private done(message: string): void {
    this.formOpen.set(false);
    this.toast.success(this.t(message));
    this.loadEndpoints();
  }

  private failed(message: string): (error: unknown) => void {
    return (error) => this.toast.failure(error, this.t(message));
  }
}
