import { KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { concatMap, finalize, range, Subscription } from 'rxjs';
import { UpstreamApi } from '../../core/models';
import { LocalizedNumberPipe } from '../../core/pipes/localized-number.pipe';
import { AuthService } from '../../core/services/auth.service';
import { GatewayApiService } from './gateway-api.service';
import { GatewayCallResult, HttpMethod } from './gateway.models';
import { TranslationService } from '../../core/services/translation.service';
import { LoadStateComponent } from '../../core/components/load-state.component';
import { loader } from '../../core/utils/loader';
import { HintComponent } from '../../core/components/hint.component';

/** The gateway knows no other form (ApiKeyRules in the backend). */
const API_KEY = /^sk_live_[A-Za-z0-9_-]{32}$/;
const BURST = 20;
/** More text than this makes the page slow and helps nobody. */
const SHOWN_CHARACTERS = 100_000;

/** A text as one argument of a shell command. */
const quoted = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * Sends real requests through the gateway with an API key, exactly as a
 * customer's backend would, and shows what the gateway did: status, latency,
 * rate-limit headers, cache status and the (possibly masked) body.
 */
@Component({
  selector: 'app-playground-page',
  standalone: true,
  imports: [HintComponent, FormsModule, KeyValuePipe, LoadStateComponent, LocalizedNumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">{{ i18n.t('pg.title') }}</h1>
        <p class="text-sm text-muted mt-1">
          {{ i18n.t('pg.subtitle') }}
          <app-hint [text]="i18n.t('pg.more')" />
        </p>
      </div>

      <div class="grid lg:grid-cols-2 gap-6">
        <div class="panel rounded-2xl p-5 space-y-4">
          <app-load-state [of]="apisLoad" (retry)="loadApis()">
            <label class="block text-xs text-body">
              {{ i18n.t('pg.api') }}
              <select
                [ngModel]="apiSlug()"
                (ngModelChange)="apiSlug.set($event)"
                class="field mt-1"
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
            <label class="block text-xs text-body">
              {{ i18n.t('pg.method') }}
              <select [ngModel]="method()" (ngModelChange)="method.set($event)" class="field mt-1">
                @for (m of methods; track m) {
                  <option [value]="m">{{ m }}</option>
                }
              </select>
            </label>
            <label class="block text-xs text-body">
              {{ i18n.t('pg.path') }}
              <input
                [ngModel]="path()"
                (ngModelChange)="path.set($event)"
                placeholder="/rates"
                class="field mt-1 font-mono"
              />
            </label>
          </div>

          <label class="block text-xs text-body">
            {{ i18n.t('pg.query') }}
            <input
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
              placeholder="currency=USD"
              class="field mt-1 font-mono"
            />
          </label>

          @if (method() !== 'GET' && method() !== 'DELETE') {
            <label class="block text-xs text-body">
              {{ i18n.t('pg.body') }}
              <textarea
                [ngModel]="body()"
                (ngModelChange)="body.set($event)"
                rows="5"
                class="field mt-1 font-mono"
              ></textarea>
            </label>
          }

          <label class="block text-xs text-body">
            X-API-KEY
            <input
              type="password"
              [ngModel]="apiKey()"
              (ngModelChange)="apiKey.set($event)"
              placeholder="sk_live_..."
              autocomplete="off"
              aria-describedby="key-hint"
              class="field mt-1 font-mono"
            />
            <span id="key-hint" class="block mt-1 text-amber-700">
              @if (apiKey() && !validKey()) {
                {{ i18n.t('pg.key_hint') }}
              }
            </span>
          </label>

          <div class="text-[11px] font-mono text-muted break-all">
            {{ method() }} {{ previewUrl() }}
          </div>

          <div class="flex gap-2">
            <button (click)="send()" [disabled]="!canSend() || sending()" class="btn-main flex-1">
              {{ sending() ? i18n.t('pg.sending') : i18n.t('pg.send') }}
            </button>
            @if (sending()) {
              <button type="button" (click)="stop()" class="btn-plain">
                {{ i18n.t('pg.stop') }}
              </button>
            } @else {
              <button
                type="button"
                (click)="burst()"
                [disabled]="!canSend()"
                class="btn-plain"
                [title]="i18n.t('pg.burst_title')"
              >
                {{ i18n.t('pg.burst') }}
              </button>
            }
            <app-hint class="self-center" [text]="i18n.t('pg.burst_hint')" />
          </div>
        </div>

        <div class="panel rounded-2xl p-5 space-y-4 min-h-[320px]">
          @if (result(); as r) {
            <div class="flex items-center gap-3">
              <span
                class="px-2.5 py-1 rounded-lg text-xs font-bold"
                [class]="statusClass(r.status)"
                >{{ r.status || 'ERR' }}</span
              >
              <span class="text-xs text-muted">{{
                i18n.t('pg.browser_ms', { ms: r.durationMs | appNumber })
              }}</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-[11px] font-mono">
              @for (h of r.headers | keyvalue; track h.key) {
                <div class="text-muted">{{ h.key }}</div>
                <div class="text-ink truncate">{{ h.value }}</div>
              }
            </div>
            <pre
              class="text-xs font-mono text-emerald-700 bg-soft rounded-xl p-3 overflow-auto max-h-[360px]"
              >{{ shownBody() }}</pre>
            @if (r.body.length > shownCharacters) {
              <p class="text-xs text-muted">
                {{ i18n.t('pg.cut', { n: shownCharacters | appNumber }) }}
              </p>
            }
          } @else if (failed()) {
            <p role="alert" class="text-sm text-rose-700">{{ i18n.t('pg.failed') }}</p>
          } @else {
            <p class="text-sm text-muted">{{ i18n.t('pg.result_placeholder') }}</p>
          }

          @if (burstSummary(); as b) {
            <div class="text-xs text-body border-t border-line pt-3">
              {{ i18n.t('pg.burst_result', b) }}
            </div>
          }

          <div class="border-t border-line pt-3">
            <div class="text-[11px] text-muted mb-1">{{ i18n.t('pg.curl') }}</div>
            <pre class="text-[11px] font-mono text-body whitespace-pre-wrap break-all">{{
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
  private readonly destroyRef = inject(DestroyRef);
  private running?: Subscription;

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
  /** The request could not even be sent. */
  protected readonly failed = signal(false);
  protected readonly burstSummary = signal<Record<'n' | 'ok' | 'limited' | 'other', number> | null>(
    null,
  );
  protected readonly shownCharacters = SHOWN_CHARACTERS;

  private readonly orgSlug = computed(() => this.auth.organization()?.slug ?? '');
  protected readonly validKey = computed(() => API_KEY.test(this.apiKey().trim()));
  protected readonly canSend = computed(() => !!this.apiSlug() && this.validKey());
  protected readonly shownBody = computed(() => {
    const { status, body } = this.result() ?? { status: 0, body: '' };
    if (status === 0) return this.i18n.t('pg.no_answer');
    try {
      return JSON.stringify(JSON.parse(body), null, 2).slice(0, SHOWN_CHARACTERS);
    } catch {
      return body.slice(0, SHOWN_CHARACTERS);
    }
  });
  protected readonly previewUrl = computed(() => {
    const q = this.query().trim().replace(/^\?/, '');
    return `${this.gateway.gatewayUrl(this.orgSlug(), this.apiSlug() || '<api>', this.path())}${q ? `?${q}` : ''}`;
  });
  protected readonly curl = computed(() => {
    const parts = [
      `curl -X ${this.method()} ${quoted(this.previewUrl())}`,
      `-H 'X-API-KEY: <your key>'`,
    ];
    if (this.hasBody())
      parts.push(`-H 'Content-Type: application/json'`, `--data-raw ${quoted(this.body())}`);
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
    this.call(1);
  }

  /** One after another, so the token bucket's behaviour is visible. */
  burst(): void {
    this.call(BURST);
  }

  stop(): void {
    this.running?.unsubscribe();
  }

  /** Every call is billed: nothing is sent once the page is left or "Stop" is pressed. */
  private call(times: number): void {
    const request = this.request();
    const summary = { n: 0, ok: 0, limited: 0, other: 0 };
    this.sending.set(true);
    this.failed.set(false);
    this.burstSummary.set(null);
    this.running = range(times)
      .pipe(
        concatMap(() => this.gateway.call(request)),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.sending.set(false);
          if (times > 1) this.burstSummary.set(summary);
        }),
      )
      .subscribe({
        next: (result) => {
          summary.n++;
          if (result.status === 429) summary.limited++;
          else if (result.status >= 200 && result.status < 300) summary.ok++;
          else summary.other++;
          this.result.set(result);
        },
        error: () => {
          this.result.set(null);
          this.failed.set(true);
        },
      });
  }

  statusClass(status: number): string {
    if (status >= 200 && status < 300) return 'bg-emerald-50 text-emerald-700';
    if (status > 0 && status < 500) return 'bg-amber-50 text-amber-700';
    return 'bg-rose-50 text-rose-700';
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
      apiKey: this.apiKey().trim(),
      body: this.hasBody() ? this.body() : undefined,
    };
  }
}
