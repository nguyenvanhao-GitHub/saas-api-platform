import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  TraceQuery,
  TRACES_AT_A_TIME,
  TracingService,
} from '../../../core/services/tracing.service';
import { RequestTrace, TraceWaterfall } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { ToastService } from '../../../core/services/toast.service';
import { Action } from '../../../core/utils/action';
import { TranslationService } from '../../../core/services/translation.service';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { loader } from '../../../core/utils/loader';

@Component({
  selector: 'app-tracing',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadStateComponent, LocalizedDatePipe],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">{{ t('tracing.title') }}</h1>
          <p class="text-sm text-muted mt-1">{{ t('tracing.subtitle') }}</p>
        </div>
        <button (click)="loadTraces()" class="btn-plain">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          {{ t('btn.refresh') }}
        </button>
      </div>

      <form (ngSubmit)="search()" class="flex flex-col sm:flex-row gap-2 max-w-3xl">
        <select
          name="outcome"
          [(ngModel)]="outcome"
          (ngModelChange)="search()"
          [attr.aria-label]="t('tracing.outcome')"
          class="field w-auto"
        >
          <option value="">{{ t('tracing.every_outcome') }}</option>
          <option value="SUCCESS">{{ t('tracing.only_ok') }}</option>
          <option value="ERROR">{{ t('tracing.only_errors') }}</option>
        </select>
        <input
          type="search"
          name="search"
          maxlength="200"
          [(ngModel)]="text"
          [placeholder]="t('tracing.search')"
          [attr.aria-label]="t('tracing.search')"
          class="field flex-1 min-w-0"
        />
        <button type="submit" class="btn-plain">{{ t('admin.search_btn') }}</button>
      </form>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-1 panel rounded-2xl overflow-hidden p-4 space-y-3">
          <h2 class="text-sm font-bold text-ink uppercase tracking-wider">
            {{ t('tracing.recent_traces') }}
          </h2>
          <app-load-state [of]="tracesLoad" (retry)="loadTraces()">
            <div class="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              @for (trace of traces(); track trace.traceId) {
                <button
                  type="button"
                  (click)="selectTrace(trace.traceId)"
                  [ngClass]="
                    selectedTraceId() === trace.traceId
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-line bg-soft'
                  "
                  class="w-full text-left p-3 rounded-xl border hover:border-edge cursor-pointer transition-all"
                >
                  <div class="flex items-center justify-between mb-1">
                    <span class="min-w-0 break-all text-xs font-bold font-mono text-ink"
                      >{{ trace.httpMethod }} {{ trace.endpoint }}</span
                    >
                    <span
                      class="text-[10px] font-mono px-2 py-0.5 rounded"
                      [ngClass]="
                        trace.httpStatus >= 400
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      "
                    >
                      {{ trace.httpStatus }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-3 text-[11px] text-muted">
                    <span class="min-w-0 truncate" [title]="trace.traceId">{{
                      trace.timestamp | appDate: 'medium'
                    }}</span>
                    <span class="shrink-0 text-amber-700 font-semibold"
                      >{{ trace.durationMs }}ms</span
                    >
                  </div>
                </button>
              } @empty {
                <p class="py-8 text-center text-xs text-muted">
                  {{
                    t(applied.search || applied.outcome ? 'tracing.none_found' : 'tracing.empty')
                  }}
                </p>
              }
              @if (more()) {
                <button
                  type="button"
                  (click)="loadOlder()"
                  [disabled]="older.busy()"
                  class="btn-plain w-full"
                >
                  {{ t('tracing.older') }}
                </button>
              }
            </div>
          </app-load-state>
        </div>

        <div class="lg:col-span-2 panel rounded-2xl overflow-hidden p-6">
          @if (selectedTraceId()) {
            <app-load-state [of]="detailLoad" (retry)="selectTrace(selectedTraceId())">
              @if (waterfall(); as wf) {
                <div>
                  <div class="flex items-center justify-between pb-4 mb-6 border-b border-line">
                    <div>
                      <span class="text-xs font-mono text-brand-700 font-semibold"
                        >TRACE: {{ wf.traceId }}</span
                      >
                      <h3 class="text-lg font-bold text-ink mt-0.5">
                        {{ wf.httpMethod }} {{ wf.endpoint }}
                      </h3>
                    </div>
                    <div class="text-right">
                      <div class="text-2xl font-extrabold text-amber-700 font-mono">
                        {{ wf.totalDurationMs }}ms
                      </div>
                      <div class="text-[11px] text-muted">{{ t('tracing.breakdown') }}</div>
                    </div>
                  </div>
                  <div class="space-y-4">
                    @for (span of wf.spans; track span.name) {
                      <div class="space-y-1.5">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-medium text-body">{{ span.name }}</span>
                          <span class="font-mono text-muted">{{ span.durationMs }}ms</span>
                        </div>
                        <div class="w-full bg-line rounded-full h-3 overflow-hidden p-0.5 flex">
                          <div
                            [style.margin-left.%]="span.offsetPercent"
                            [style.width.%]="span.widthPercent"
                            class="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 shadow-sm transition-all duration-500"
                          ></div>
                        </div>
                      </div>
                    }
                  </div>
                  <div class="grid grid-cols-3 gap-3 mt-8 pt-6 border-t border-line">
                    <div class="bg-soft p-3.5 rounded-xl border border-line">
                      <div class="text-[11px] text-muted font-medium">
                        {{ t('tracing.stage_auth') }}
                      </div>
                      <div class="text-base font-bold text-brand-700 font-mono mt-0.5">
                        {{ wf.authLatencyMs }}ms
                      </div>
                    </div>
                    <div class="bg-soft p-3.5 rounded-xl border border-line">
                      <div class="text-[11px] text-muted font-medium">
                        {{ t('tracing.stage_limits') }}
                      </div>
                      <div class="text-base font-bold text-brand-700 font-mono mt-0.5">
                        {{ wf.gatewayLatencyMs }}ms
                      </div>
                    </div>
                    <div class="bg-soft p-3.5 rounded-xl border border-line">
                      <div class="text-[11px] text-muted font-medium">
                        {{ t('tracing.stage_upstream') }}
                      </div>
                      <div class="text-base font-bold text-emerald-700 font-mono mt-0.5">
                        {{ wf.upstreamLatencyMs }}ms
                      </div>
                    </div>
                  </div>
                </div>
              }
            </app-load-state>
          } @else {
            <div class="h-64 flex flex-col items-center justify-center text-muted">
              <svg
                class="w-10 h-10 mb-2 text-faint"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
              <p class="text-sm">{{ t('tracing.select_trace_prompt') }}</p>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class TracingComponent implements OnInit {
  private tracingService = inject(TracingService);
  private trans = inject(TranslationService);

  traces = signal<RequestTrace[]>([]);
  selectedTraceId = signal<string>('');
  waterfall = signal<TraceWaterfall | null>(null);
  private toast = inject(ToastService);
  protected outcome: NonNullable<TraceQuery['outcome']> = '';
  protected text = '';
  /** What the list on screen was asked for. */
  protected applied: TraceQuery = {};
  /** The last answer was full, so there may be older ones. */
  protected readonly more = signal(false);
  protected readonly older = new Action();
  protected readonly tracesLoad = loader();
  protected readonly detailLoad = loader();

  t(key: string): string {
    return this.trans.t(key);
  }

  ngOnInit() {
    this.loadTraces();
  }

  protected search() {
    this.applied = { outcome: this.outcome, search: this.text.trim() };
    this.selectedTraceId.set('');
    this.loadTraces();
  }

  loadTraces() {
    this.tracesLoad.run(this.tracingService.getTraces(this.applied), (traces) => {
      this.traces.set(traces);
      this.more.set(traces.length === TRACES_AT_A_TIME);
      if (traces.length > 0 && !this.selectedTraceId()) this.selectTrace(traces[0].traceId);
    });
  }

  protected loadOlder() {
    const before = this.traces().at(-1)?.timestamp;
    this.older.run(this.tracingService.getTraces({ ...this.applied, before }), {
      next: (traces) => {
        this.traces.update((list) => [...list, ...traces]);
        this.more.set(traces.length === TRACES_AT_A_TIME);
      },
      error: (error: unknown) => this.toast.failure(error, this.t('common.load_failed')),
    });
  }

  selectTrace(traceId: string) {
    this.selectedTraceId.set(traceId);
    this.detailLoad.run(this.tracingService.getWaterfall(traceId), (wf) => this.waterfall.set(wf));
  }
}
