import { KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { GatewayApiService } from './gateway-api.service';
import { GatewayCallResult, HttpMethod, UpstreamApi } from './gateway.models';
import { TranslationService } from '../../core/services/translation.service';
import { LoadStateComponent } from '../../core/components/load-state.component';
import { loader } from '../../core/utils/loader';

/**
 * Sends real requests through the gateway with an API key, exactly as a
 * customer's backend would, and shows what the gateway did: status, latency,
 * rate-limit headers, cache status and the (possibly masked) body.
 */
@Component({
  selector: 'app-playground-page',
  standalone: true,
  imports: [FormsModule, KeyValuePipe, LoadStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('pg.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">
          {{ i18n.t('pg.subtitle') }}
        </p>
      </div>

      <div class="grid lg:grid-cols-2 gap-6">
        <div class="glass-panel rounded-2xl border border-slate-800 p-5 space-y-4">
          <app-load-state [of]="apisLoad" (retry)="loadApis()">
            <label class="block text-xs text-slate-300">
              {{ i18n.t('pg.api') }}
              <select
                [ngModel]="apiSlug()"
                (ngModelChange)="apiSlug.set($event)"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                @for (api of apis(); track api.id) {
                  <option [value]="api.slug">{{ api.name }} ({{ api.slug }})</option>
                } @empty {
                  <option value="">{{ i18n.t('pg.no_apis') }}</option>
                }
              </select>
            </label>
          </app-load-state>

          <div class="grid grid-cols-[110px_1fr] gap-3">
            <label class="block text-xs text-slate-300">
              {{ i18n.t('pg.method') }}
              <select
                [ngModel]="method()"
                (ngModelChange)="method.set($event)"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                @for (m of methods; track m) {
                  <option [value]="m">{{ m }}</option>
                }
              </select>
            </label>
            <label class="block text-xs text-slate-300">
              {{ i18n.t('pg.path') }}
              <input
                [ngModel]="path()"
                (ngModelChange)="path.set($event)"
                placeholder="/rates"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
              />
            </label>
          </div>

          <label class="block text-xs text-slate-300">
            {{ i18n.t('pg.query') }}
            <input
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
              placeholder="currency=USD"
              class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
            />
          </label>

          @if (method() !== 'GET' && method() !== 'DELETE') {
            <label class="block text-xs text-slate-300">
              {{ i18n.t('pg.body') }}
              <textarea
                [ngModel]="body()"
                (ngModelChange)="body.set($event)"
                rows="5"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
              ></textarea>
            </label>
          }

          <label class="block text-xs text-slate-300">
            X-API-KEY
            <input
              type="password"
              [ngModel]="apiKey()"
              (ngModelChange)="apiKey.set($event)"
              placeholder="sk_live_..."
              autocomplete="off"
              class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
            />
          </label>

          <div class="text-[11px] font-mono text-slate-500 break-all">
            {{ method() }} {{ previewUrl() }}
          </div>

          <div class="flex gap-2">
            <button
              (click)="send()"
              [disabled]="!canSend() || sending()"
              class="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {{ sending() ? i18n.t('pg.sending') : i18n.t('pg.send') }}
            </button>
            <button
              (click)="burst()"
              [disabled]="!canSend() || sending()"
              class="px-3 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs disabled:opacity-50"
              [title]="i18n.t('pg.burst_title')"
            >
              {{ i18n.t('pg.burst') }}
            </button>
          </div>
        </div>

        <div class="glass-panel rounded-2xl border border-slate-800 p-5 space-y-4 min-h-[320px]">
          @if (result(); as r) {
            <div class="flex items-center gap-3">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-bold"
                [class]="statusClass(r.status)"
                >{{ r.status || 'ERR' }}</span
              >
              <span class="text-xs text-slate-400">{{
                i18n.t('pg.browser_ms', { ms: r.durationMs })
              }}</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-[11px] font-mono">
              @for (h of r.headers | keyvalue; track h.key) {
                <div class="text-slate-500">{{ h.key }}</div>
                <div class="text-slate-200 truncate">{{ h.value }}</div>
              }
            </div>
            <pre
              class="text-xs font-mono text-emerald-200 bg-slate-950/60 rounded-xl p-3 overflow-auto max-h-[360px]"
              >{{ pretty(r.body) }}</pre>
          } @else {
            <p class="text-sm text-slate-500">{{ i18n.t('pg.result_placeholder') }}</p>
          }

          @if (!burstSummary()) {
            <p class="text-[11px] text-slate-500">
              {{ i18n.t('pg.burst_hint') }}
            </p>
          }
          @if (burstSummary(); as b) {
            <div class="text-xs text-slate-300 border-t border-slate-800 pt-3">
              {{ i18n.t('pg.burst_result', { ok: b.ok, limited: b.limited, other: b.other }) }}
            </div>
          }

          <div class="border-t border-slate-800 pt-3">
            <div class="text-[11px] text-slate-500 mb-1">{{ i18n.t('pg.curl') }}</div>
            <pre class="text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all">{{
              curl()
            }}</pre>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PlaygroundPage implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private readonly gateway = inject(GatewayApiService);
  private readonly auth = inject(AuthService);

  protected readonly methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly apisLoad = loader();
  protected readonly apiSlug = signal('');
  protected readonly method = signal<HttpMethod>('GET');
  protected readonly path = signal('/rates');
  protected readonly query = signal('');
  protected readonly body = signal('{\n  "from": "USD",\n  "to": "VND",\n  "amount": 100\n}');
  protected readonly apiKey = signal('');
  protected readonly sending = signal(false);
  protected readonly result = signal<GatewayCallResult | null>(null);
  protected readonly burstSummary = signal<{ ok: number; limited: number; other: number } | null>(
    null,
  );

  private readonly orgSlug = computed(() => this.auth.organization()?.slug ?? '');
  protected readonly canSend = computed(
    () => !!this.apiSlug() && this.apiKey().startsWith('sk_live_'),
  );
  protected readonly previewUrl = computed(() => {
    const q = this.query().trim().replace(/^\?/, '');
    return `${this.gateway.gatewayUrl(this.orgSlug(), this.apiSlug() || '<api>', this.path())}${q ? `?${q}` : ''}`;
  });
  protected readonly curl = computed(() => {
    const parts = [
      `curl -X ${this.method()} '${this.previewUrl()}'`,
      `-H 'X-API-KEY: ${this.apiKey() ? 'sk_live_…' : '<your key>'}'`,
    ];
    if (this.hasBody())
      parts.push(`-H 'Content-Type: application/json'`, `-d '${this.body().replace(/\s+/g, ' ')}'`);
    return parts.join(' \\\n  ');
  });

  ngOnInit(): void {
    this.loadApis();
  }

  /** The gateway refuses a paused API, so only those that are on are offered. */
  loadApis(): void {
    this.apisLoad.run(this.gateway.listApis(), (apis) => {
      const active = apis.filter((api) => api.isActive);
      this.apis.set(active);
      this.apiSlug.set(active[0]?.slug ?? '');
    });
  }

  send(): void {
    this.sending.set(true);
    this.burstSummary.set(null);
    this.gateway.call(this.request()).subscribe((result) => {
      this.result.set(result);
      this.sending.set(false);
    });
  }

  /** Fires 20 sequential requests so the token bucket's behaviour is visible. */
  async burst(): Promise<void> {
    this.sending.set(true);
    const summary = { ok: 0, limited: 0, other: 0 };
    for (let i = 0; i < 20; i++) {
      const result = await new Promise<GatewayCallResult>((resolve) =>
        this.gateway.call(this.request()).subscribe(resolve),
      );
      if (result.status === 429) summary.limited++;
      else if (result.status >= 200 && result.status < 300) summary.ok++;
      else summary.other++;
      this.result.set(result);
    }
    this.burstSummary.set(summary);
    this.sending.set(false);
  }

  statusClass(status: number): string {
    if (status >= 200 && status < 300) return 'bg-emerald-500/15 text-emerald-300';
    if (status === 429 || status < 500) return 'bg-amber-500/15 text-amber-300';
    return 'bg-rose-500/15 text-rose-300';
  }

  pretty(body: string): string {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  }

  private hasBody(): boolean {
    return this.method() !== 'GET' && this.method() !== 'DELETE' && this.body().trim().length > 0;
  }

  private request() {
    return {
      orgSlug: this.orgSlug(),
      apiSlug: this.apiSlug(),
      method: this.method(),
      path: this.path(),
      query: this.query(),
      apiKey: this.apiKey(),
      body: this.hasBody() ? this.body() : undefined,
    };
  }
}
