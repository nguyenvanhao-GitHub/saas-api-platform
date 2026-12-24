import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal, inject } from '@angular/core';
import { TimeSeriesPoint } from '../models';
import { LocalizedNumberPipe } from '../pipes/localized-number.pipe';
import { TranslationService } from '../services/translation.service';

const WIDTH = 720;
const HEIGHT = 180;

/**
 * Hourly gateway traffic for the active organization: total requests as an
 * area, failed requests (4xx + 5xx) as a line. Data comes from
 * GET /analytics/overview, which returns one point per hour, empty hours included.
 */
@Component({
  selector: 'app-traffic-chart',
  // Inline by default, which drops the vertical spacing of the page around it.
  host: { class: 'block' },
  standalone: true,
  imports: [DatePipe, LocalizedNumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="text-base font-bold text-white">{{ title() || i18n.t('chart.title') }}</h3>
          <p class="text-xs text-slate-400 mt-0.5">
            {{ i18n.t('chart.subtitle') }}
          </p>
        </div>
        <div
          class="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800"
        >
          <button
            (click)="chartType.set('area')"
            [class]="
              chartType() === 'area' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
            "
            class="px-3 py-1 rounded-lg text-xs font-semibold"
          >
            {{ i18n.t('chart.area') }}
          </button>
          <button
            (click)="chartType.set('bar')"
            [class]="
              chartType() === 'bar' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
            "
            class="px-3 py-1 rounded-lg text-xs font-semibold"
          >
            {{ i18n.t('chart.bar') }}
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300">
        <span class="flex items-center gap-1.5">
          <span class="w-2.5 h-2.5 rounded-full bg-indigo-400"></span>
          {{ i18n.t('chart.total') }}
          <strong class="text-white">{{ total() | appNumber }} req</strong>
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
          {{ i18n.t('chart.errors') }}
          <strong class="text-rose-300">{{ failed() | appNumber }} req</strong>
        </span>
        @if (peak(); as p) {
          <span>
            {{ i18n.t('chart.peak') }}
            <strong class="text-white">{{ p.bucket | date: 'HH:mm' }}</strong> ({{
              p.totalRequests | appNumber
            }}
            req)
          </span>
        }
      </div>

      @if (total() === 0) {
        <div
          class="h-56 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-800 rounded-xl"
        >
          {{ i18n.t('chart.empty') }}
        </div>
      } @else if (chartType() === 'area') {
        <div>
          <svg
            class="w-full h-48 overflow-visible"
            [attr.viewBox]="'0 0 ' + width + ' ' + (height + 10)"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="trafficGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#6366f1" stop-opacity="0.45" />
                <stop offset="100%" stop-color="#6366f1" stop-opacity="0" />
              </linearGradient>
            </defs>
            @for (y of gridLines; track y) {
              <line
                x1="0"
                [attr.y1]="y"
                [attr.x2]="width"
                [attr.y2]="y"
                stroke="#334155"
                stroke-dasharray="4 4"
                stroke-opacity="0.4"
              />
            }
            <path [attr.d]="areaPath()" fill="url(#trafficGradient)" />
            <path
              [attr.d]="linePath('total')"
              fill="none"
              stroke="#818cf8"
              stroke-width="2.5"
              stroke-linejoin="round"
              vector-effect="non-scaling-stroke"
            />
            <path
              [attr.d]="linePath('failed')"
              fill="none"
              stroke="#fb7185"
              stroke-width="1.5"
              stroke-dasharray="5 3"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <div class="flex justify-between text-[11px] text-slate-500 mt-2">
            @for (label of axisLabels(); track label.bucket) {
              <span>{{ label.bucket | date: 'HH:mm' }}</span>
            }
          </div>
        </div>
      } @else {
        <div class="h-56 flex items-end gap-1">
          @for (point of points(); track point.bucket) {
            <div
              class="flex-1 h-full flex flex-col justify-end group relative"
              [title]="
                (point.bucket | date: 'HH:mm') + ' · ' + (point.totalRequests | appNumber) + ' req'
              "
            >
              <div
                class="w-full bg-rose-500/80 rounded-t-sm"
                [style.height.%]="pct(point.clientErrors + point.serverErrors)"
              ></div>
              <div
                class="w-full bg-indigo-500/80"
                [style.height.%]="pct(point.successRequests)"
              ></div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class TrafficChartComponent {
  protected readonly i18n = inject(TranslationService);
  /** Defaults to the translated chart title. */
  readonly title = input('');
  readonly points = input<TimeSeriesPoint[]>([]);

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly gridLines = [10, 10 + HEIGHT / 3, 10 + (2 * HEIGHT) / 3, 10 + HEIGHT];
  protected readonly chartType = signal<'area' | 'bar'>('area');

  protected readonly total = computed(() =>
    this.points().reduce((sum, p) => sum + p.totalRequests, 0),
  );
  protected readonly failed = computed(() =>
    this.points().reduce((sum, p) => sum + p.clientErrors + p.serverErrors, 0),
  );
  protected readonly peak = computed(() =>
    this.points().reduce<TimeSeriesPoint | null>(
      (best, p) => (p.totalRequests > (best?.totalRequests ?? 0) ? p : best),
      null,
    ),
  );
  private readonly max = computed(() => Math.max(1, ...this.points().map((p) => p.totalRequests)));

  /** Every 4th hour, so labels never overlap. */
  protected readonly axisLabels = computed(() => this.points().filter((_, i) => i % 4 === 0));

  protected pct(value: number): number {
    return (value / this.max()) * 100;
  }

  private coords(series: 'total' | 'failed'): Array<[number, number]> {
    const pts = this.points();
    const step = pts.length > 1 ? WIDTH / (pts.length - 1) : 0;
    return pts.map((p, i) => {
      const value = series === 'total' ? p.totalRequests : p.clientErrors + p.serverErrors;
      return [i * step, 10 + HEIGHT - (value / this.max()) * HEIGHT];
    });
  }

  protected linePath(series: 'total' | 'failed'): string {
    return this.coords(series)
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');
  }

  protected areaPath(): string {
    const pts = this.coords('total');
    if (pts.length === 0) return '';
    const last = pts[pts.length - 1][0];
    return `${this.linePath('total')} L ${last} ${10 + HEIGHT} L 0 ${10 + HEIGHT} Z`;
  }
}
