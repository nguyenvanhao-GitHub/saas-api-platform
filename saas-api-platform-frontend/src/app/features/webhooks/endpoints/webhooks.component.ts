import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WebhookService } from '../../../core/services/webhook.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { WebhookDeliveryLog, WebhookEndpoint, WebhookWithSecret } from '../../../core/models';

import { WebhookSecretDialogComponent } from './webhook-secret-dialog.component';
import { HttpErrorResponse } from '@angular/common/http';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-webhooks',
  standalone: true,
  imports: [
    CommonModule,
    DialogComponent,
    FormsModule,
    HasPermissionDirective,
    LoadStateComponent,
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
          (click)="showCreateModal.set(true)"
          class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all flex items-center justify-center gap-2"
        >
          {{ t('wh.register_btn') }}
        </button>
      </div>

      <!-- Create Modal -->
      @if (showCreateModal()) {
        <app-dialog
          [heading]="t('wh.register_btn')"
          (closed)="showCreateModal.set(false)"
          [busy]="saving.busy()"
        >
          <div>
            <label
              for="webhook-newUrl"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ t('wh.field_url') }}</label
            >
            <input
              id="webhook-newUrl"
              [(ngModel)]="newUrl"
              placeholder="https://my-app.com/api/webhook"
              class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-brand-500"
            />
          </div>
          <div>
            <label
              for="webhook-newEvents"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ t('wh.field_events') }}</label
            >
            <input
              id="webhook-newEvents"
              [(ngModel)]="newEvents"
              placeholder="invoice.paid,subscription.created"
              class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-brand-500"
            />
            <p class="text-[11px] text-slate-500 mt-1">
              {{ t('wh.events_hint') }}
            </p>
          </div>
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              (click)="showCreateModal.set(false)"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
            >
              {{ t('btn.cancel') }}
            </button>
            <button
              (click)="createEndpoint()"
              [disabled]="saving.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              {{ t('btn.save') }}
            </button>
          </div>
        </app-dialog>
      }

      <!-- Endpoints List -->
      <app-load-state [of]="endpointsLoad" (retry)="loadEndpoints()">
        <div class="space-y-4">
          @if (endpoints().length === 0) {
            <div
              class="glass-panel p-12 text-center rounded-2xl border border-slate-800 text-slate-400 text-xs"
            >
              {{ t('wh.empty') }}
            </div>
          }

          @for (ep of endpoints(); track ep.id) {
            <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div class="flex items-center gap-3">
                    <span
                      class="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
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
                    @for (ev of ep.events.split(','); track ev) {
                      <span
                        class="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-mono text-slate-300"
                      >
                        {{ ev.trim() }}
                      </span>
                    }
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    *appHasPermission="'webhook:write'"
                    (click)="testPing(ep.id)"
                    [disabled]="changing.busy()"
                    class="px-3.5 py-2 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-400 text-xs font-semibold border border-brand-500/20 transition-all flex items-center gap-1.5"
                  >
                    {{ t('wh.ping_btn') }}
                  </button>
                  <button
                    (click)="viewLogs(ep.id)"
                    class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-all flex items-center gap-1.5"
                  >
                    🔍 {{ t('wh.inspect_logs') }}
                  </button>
                  <button
                    *appHasPermission="'webhook:write'"
                    (click)="rotateSecret(ep)"
                    [disabled]="changing.busy()"
                    class="px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold border border-amber-500/20 transition-all"
                  >
                    {{ t('wh.rotate_btn') }}
                  </button>
                  <button
                    *appHasPermission="'webhook:write'"
                    (click)="deleteEndpoint(ep.id)"
                    [disabled]="changing.busy()"
                    class="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs transition-all"
                    [title]="t('btn.delete')"
                    [attr.aria-label]="t('btn.delete')"
                  >
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          }
        </div>
      </app-load-state>

      @if (revealed(); as hook) {
        <app-webhook-secret-dialog [hook]="hook" (closed)="revealed.set(null)" />
      }

      <!-- Webhook Delivery Inspector Modal -->
      @if (selectedLogs()) {
        <app-dialog
          [heading]="t('wh.logs_modal_title')"
          (closed)="selectedLogs.set(null)"
          width="56rem"
        >
          <p class="text-xs text-slate-400">{{ t('wh.logs_hint') }}</p>
          <div class="space-y-4">
            @if (selectedLogs()?.length === 0) {
              <div class="text-center py-12 text-xs text-slate-400">
                {{ t('wh.no_logs') }}
              </div>
            }
            @for (log of selectedLogs(); track log.id) {
              <div class="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-2.5">
                    <span
                      [class]="
                        log.success ||
                        (log.responseStatus &&
                          log.responseStatus >= 200 &&
                          log.responseStatus < 300)
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      "
                      class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border"
                    >
                      {{ log.responseStatus ? 'HTTP ' + log.responseStatus : t('wh.no_answer') }}
                    </span>
                    <span class="font-mono font-bold text-white">{{ log.eventType }}</span>
                    @if (log.latencyMs !== undefined && log.latencyMs !== null) {
                      <span
                        class="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]"
                      >
                        ⏱ {{ log.latencyMs }}ms
                      </span>
                    }
                    @if (log.retryCount) {
                      <span
                        class="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono text-[10px]"
                      >
                        {{ t('wh.retry_no', { n: log.retryCount }) }}
                      </span>
                    }
                  </div>
                  <span class="text-[11px] font-mono text-slate-500">{{
                    log.createdAt | date: 'yyyy-MM-dd HH:mm:ss'
                  }}</span>
                </div>
                <!-- Payload & Response Detail -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div class="space-y-1">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {{ t('wh.th_payload') }}
                    </div>
                    <pre
                      class="p-3 rounded-lg bg-black/60 border border-slate-800 font-mono text-[11px] text-emerald-400 overflow-x-auto max-h-36 whitespace-pre-wrap"
                      >{{ formatJson(log.payload) }}</pre>
                  </div>
                  <div class="space-y-1">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {{ t('wh.th_response') }}
                    </div>
                    <pre
                      class="p-3 rounded-lg bg-black/60 border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-36 whitespace-pre-wrap"
                      >{{ log.responseBody || t('wh.empty_body') }}</pre>
                  </div>
                </div>
              </div>
            }
          </div>
          <div class="pt-3 border-t border-slate-800 flex justify-end">
            <button
              (click)="selectedLogs.set(null)"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all"
            >
              {{ t('btn.close') }}
            </button>
          </div>
        </app-dialog>
      }
    </div>
  `,
})
export class WebhooksComponent implements OnInit {
  private webhookService = inject(WebhookService);
  private toastService = inject(ToastService);
  private confirm = inject(ConfirmService);
  private translationService = inject(TranslationService);

  public endpoints = signal<WebhookEndpoint[]>([]);
  public showCreateModal = signal(false);
  protected readonly endpointsLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();
  public selectedLogs = signal<WebhookDeliveryLog[] | null>(null);
  public revealed = signal<WebhookWithSecret | null>(null);

  public newUrl = '';
  public newEvents = 'invoice.paid,subscription.created';

  public t = (k: string, p?: Record<string, string | number>) => this.translationService.t(k, p);

  ngOnInit(): void {
    this.loadEndpoints();
  }

  loadEndpoints(): void {
    this.endpointsLoad.run(this.webhookService.getMyEndpoints(), (res) =>
      this.endpoints.set(res.data),
    );
  }

  createEndpoint(): void {
    if (!this.newUrl.trim()) {
      this.toastService.warning(this.t('wh.url_required'));
      return;
    }
    const endpoint = { targetUrl: this.newUrl.trim(), events: this.newEvents };
    this.saving.run(this.webhookService.registerEndpoint(endpoint), {
      next: (res) => {
        this.toastService.success(this.t('wh.created'));
        this.showCreateModal.set(false);
        this.newUrl = '';
        this.revealed.set(res.data);
        this.loadEndpoints();
      },
      error: (err) => this.fail(err, 'wh.create_failed'),
    });
  }

  testPing(id: string): void {
    this.changing.run(this.webhookService.testEndpoint(id), {
      next: () => this.toastService.success(this.t('wh.ping_sent')),
      error: (err) => this.fail(err, 'wh.ping_failed'),
    });
  }

  async rotateSecret(endpoint: WebhookEndpoint): Promise<void> {
    if (!(await this.confirm.ask(this.t('wh.rotate_confirm'), this.t('wh.rotate_btn')))) return;
    this.changing.run(this.webhookService.rotateSecret(endpoint.id), {
      next: (res) => {
        this.revealed.set(res.data);
        this.loadEndpoints();
      },
      error: (err) => this.fail(err, 'wh.rotate_failed'),
    });
  }

  viewLogs(id: string): void {
    this.changing.run(this.webhookService.getDeliveryLogs(id), {
      next: (res) => this.selectedLogs.set(res.data),
      error: (err) => this.fail(err, 'wh.logs_failed'),
    });
  }

  async deleteEndpoint(id: string): Promise<void> {
    if (!(await this.confirm.ask(this.t('wh.confirm_delete'), this.t('btn.delete')))) return;
    this.changing.run(this.webhookService.deleteEndpoint(id), {
      next: () => {
        this.toastService.success(this.t('wh.deleted'));
        this.loadEndpoints();
      },
      error: (err) => this.fail(err, 'wh.delete_failed'),
    });
  }

  private fail(err: HttpErrorResponse, key: string): void {
    this.toastService.error(err.error?.message || this.t(key));
  }

  formatJson(val: string): string {
    if (!val) return '{}';
    try {
      return JSON.stringify(JSON.parse(val), null, 2);
    } catch {
      return val;
    }
  }
}
