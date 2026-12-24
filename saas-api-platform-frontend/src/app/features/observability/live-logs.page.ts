import { Component, OnInit, OnDestroy, computed, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';
import {
  LiveGatewayLogEvent,
  RealtimeSocketService,
} from '../../core/services/realtime-socket.service';

@Component({
  selector: 'app-live-logs',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">{{ t('logs.title') }}</h1>
          <p class="text-sm text-muted mt-1">{{ t('logs.subtitle') }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <span
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold"
            [ngClass]="
              realtime.connected()
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-soft text-muted'
            "
          >
            <span
              class="w-2 h-2 rounded-full"
              [ngClass]="realtime.connected() ? 'bg-emerald-500 animate-pulse' : 'bg-faint'"
            ></span>
            {{ t(realtime.connected() ? 'logs.connected' : 'logs.offline') }}
          </span>
          <button
            (click)="toggleStreaming()"
            [ngClass]="isStreaming() ? 'bg-emerald-700 text-white' : 'bg-soft text-muted'"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all"
          >
            <span
              class="w-2 h-2 rounded-full"
              [ngClass]="isStreaming() ? 'bg-white animate-pulse' : 'bg-faint'"
            ></span>
            {{ isStreaming() ? t('logs.streaming_active') : t('logs.streaming_paused') }}
          </button>
          <button (click)="clearLogs()" class="btn-plain">
            {{ t('logs.clear_terminal') }}
          </button>
        </div>
      </div>

      <input
        type="search"
        [ngModel]="filter()"
        (ngModelChange)="filter.set($event)"
        [placeholder]="t('logs.filter')"
        [attr.aria-label]="t('logs.filter')"
        class="field sm:max-w-md"
      />

      <div class="panel rounded-2xl overflow-hidden">
        <div class="flex items-center justify-between px-4 py-3 bg-soft border-b border-line">
          <span class="text-[13px] font-bold text-ink">{{ t('nav.live_logs') }}</span>
          <span class="text-[11px] font-mono text-muted">{{
            t('logs.events_logged', { n: visible().length })
          }}</span>
        </div>

        <div class="p-4 font-mono text-xs space-y-2 max-h-[550px] overflow-y-auto">
          @if (logs().length === 0) {
            <div class="py-10 text-center text-muted">
              {{ realtime.connected() ? t('logs.waiting') : t('logs.disconnected') }}
            </div>
          } @else if (visible().length === 0) {
            <div class="py-10 text-center text-muted">{{ t('logs.none_match') }}</div>
          }
          @for (log of visible(); track log) {
            <div
              class="flex items-center gap-3 py-1 border-b border-line hover:bg-soft px-2 rounded transition-colors"
            >
              <span class="text-muted text-[11px]">{{ log.timestamp | date: 'HH:mm:ss' }}</span>
              <span
                class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                [ngClass]="
                  log.level === 'ERROR'
                    ? 'bg-rose-50 text-rose-700'
                    : log.level === 'WARN'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                "
              >
                {{ log.level }}
              </span>
              <span class="font-bold text-body w-12">{{ log.method }}</span>
              @if (everyOrganization()) {
                <span class="text-body w-24 truncate" [title]="log.organization">{{
                  log.organization
                }}</span>
              }
              <span class="text-muted w-20 truncate">{{ log.api }}</span>
              <span class="text-brand-700 flex-1 truncate">{{ log.path }}</span>
              <span
                class="font-bold"
                [ngClass]="log.status >= 400 ? 'text-rose-700' : 'text-emerald-700'"
                >{{ log.status }}</span
              >
              <span class="text-amber-700 text-[11px]">{{ log.latencyMs }}ms</span>
              <span class="text-muted text-[11px]">{{ log.ip }}</span>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class LiveLogsComponent implements OnInit, OnDestroy {
  private trans = inject(TranslationService);
  private auth = inject(AuthService);
  public realtime = inject(RealtimeSocketService);

  logs = signal<LiveGatewayLogEvent[]>([]);
  isStreaming = signal<boolean>(true);
  /** Platform administrators see the traffic of all organizations in one list. */
  protected readonly everyOrganization = computed(() => this.auth.can('platform:admin'));
  protected readonly filter = signal('');
  protected readonly visible = computed(() => {
    const text = this.filter().trim().toLowerCase();
    if (!text) return this.logs();
    return this.logs().filter(({ organization, api, method, path, status, ip }) =>
      [organization, api, method, path, status, ip].join(' ').toLowerCase().includes(text),
    );
  });
  private sub?: Subscription;

  t(key: string, params?: Record<string, string | number>): string {
    return this.trans.t(key, params);
  }

  ngOnInit() {
    this.realtime.connect();
    this.sub = this.realtime.gatewayLog$.subscribe((event) => {
      if (!this.isStreaming()) return;
      this.logs.update((current) => [event, ...current.slice(0, 199)]);
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  toggleStreaming() {
    this.isStreaming.set(!this.isStreaming());
  }

  clearLogs() {
    this.logs.set([]);
  }
}
