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
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('logs.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">{{ t('logs.subtitle') }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <span
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold"
            [ngClass]="
              realtime.connected()
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-400'
            "
          >
            <span
              class="w-2 h-2 rounded-full"
              [ngClass]="realtime.connected() ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'"
            ></span>
            {{ t(realtime.connected() ? 'logs.connected' : 'logs.offline') }}
          </span>
          <button
            (click)="toggleStreaming()"
            [ngClass]="isStreaming() ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all"
          >
            <span
              class="w-2 h-2 rounded-full"
              [ngClass]="isStreaming() ? 'bg-white animate-pulse' : 'bg-slate-500'"
            ></span>
            {{ isStreaming() ? t('logs.streaming_active') : t('logs.streaming_paused') }}
          </button>
          <button
            (click)="clearLogs()"
            class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
          >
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
        class="w-full sm:max-w-md px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
      />

      <div class="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
        <div
          class="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800"
        >
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-rose-500/80"></span>
            <span class="w-3 h-3 rounded-full bg-amber-500/80"></span>
            <span class="w-3 h-3 rounded-full bg-emerald-500/80"></span>
            <span class="text-xs font-mono text-slate-400 ml-2"
              >nestjs-gateway-live-tail --socket-io</span
            >
          </div>
          <span class="text-[11px] font-mono text-slate-400">{{
            t('logs.events_logged', { n: visible().length })
          }}</span>
        </div>

        <div class="p-4 font-mono text-xs space-y-2 max-h-[550px] overflow-y-auto">
          @if (logs().length === 0) {
            <div class="py-10 text-center text-slate-400">
              {{ realtime.connected() ? t('logs.waiting') : t('logs.disconnected') }}
            </div>
          } @else if (visible().length === 0) {
            <div class="py-10 text-center text-slate-400">{{ t('logs.none_match') }}</div>
          }
          @for (log of visible(); track log) {
            <div
              class="flex items-center gap-3 py-1 border-b border-slate-900/60 hover:bg-slate-900/40 px-2 rounded transition-colors"
            >
              <span class="text-slate-400 text-[11px]">{{ log.timestamp | date: 'HH:mm:ss' }}</span>
              <span
                class="px-1.5 py-0.5 rounded text-[10px] font-bold"
                [ngClass]="
                  log.level === 'ERROR'
                    ? 'bg-rose-500/10 text-rose-400'
                    : log.level === 'WARN'
                      ? 'bg-amber-500/10 text-amber-400'
                      : 'bg-emerald-500/10 text-emerald-400'
                "
              >
                {{ log.level }}
              </span>
              <span class="font-bold text-slate-300 w-12">{{ log.method }}</span>
              @if (everyOrganization()) {
                <span class="text-slate-300 w-24 truncate" [title]="log.organization">{{
                  log.organization
                }}</span>
              }
              <span class="text-slate-400 w-20 truncate">{{ log.api }}</span>
              <span class="text-brand-400 flex-1 truncate">{{ log.path }}</span>
              <span
                class="font-bold"
                [ngClass]="log.status >= 400 ? 'text-rose-400' : 'text-emerald-400'"
                >{{ log.status }}</span
              >
              <span class="text-amber-400 text-[11px]">{{ log.latencyMs }}ms</span>
              <span class="text-slate-400 text-[11px]">{{ log.ip }}</span>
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
