import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { GatewayApiService } from './gateway-api.service';
import { UpstreamApi } from './gateway.models';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

@Component({
  selector: 'app-upstream-apis-page',
  standalone: true,
  imports: [ReactiveFormsModule, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">API upstream</h1>
          <p class="text-sm text-slate-400 mt-1">
            Các API của tổ chức
            <span class="font-mono text-brand-300">{{ auth.organization()?.slug }}</span> được
            gateway proxy tại
            <span class="font-mono">/gw/{{ auth.organization()?.slug }}/&lt;slug&gt;/...</span>
          </p>
        </div>
        <button
          *appHasPermission="'upstream:write'"
          (click)="openCreate()"
          class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20"
        >
          + Thêm API
        </button>
      </div>

      @if (loading()) {
        <div class="space-y-3">
          @for (row of [1, 2, 3]; track row) {
            <div class="h-16 rounded-2xl bg-slate-800/50 animate-pulse"></div>
          }
        </div>
      } @else if (error()) {
        <div
          class="glass-panel p-6 rounded-2xl border border-rose-500/30 text-sm text-rose-300 flex items-center justify-between"
        >
          <span>{{ error() }}</span>
          <button
            (click)="load()"
            class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
          >
            Thử lại
          </button>
        </div>
      } @else if (apis().length === 0) {
        <div class="glass-panel p-10 rounded-2xl border border-slate-800 text-center">
          <p class="text-slate-300 font-semibold">Chưa có API nào</p>
          <p class="text-sm text-slate-400 mt-1">
            Thêm API đầu tiên để bắt đầu proxy request qua gateway.
          </p>
        </div>
      } @else {
        <div class="glass-panel rounded-2xl border border-slate-800 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-xs text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th class="text-left px-4 py-3">API</th>
                <th class="text-left px-4 py-3">Đường dẫn gateway</th>
                <th class="text-left px-4 py-3">Upstream</th>
                <th class="text-right px-4 py-3">Timeout</th>
                <th class="text-right px-4 py-3">Cache</th>
                <th class="text-right px-4 py-3">Giới hạn</th>
                <th class="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              @for (api of apis(); track api.id) {
                <tr class="border-b border-slate-800/60 last:border-0">
                  <td class="px-4 py-3">
                    <div class="font-semibold text-white">{{ api.name }}</div>
                    <div class="text-xs font-mono text-slate-400">{{ api.slug }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <button
                      (click)="copy(gatewayUrl(api))"
                      class="font-mono text-xs text-brand-300 hover:text-brand-200"
                      title="Sao chép URL"
                    >
                      {{ api.gatewayPath }}
                    </button>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-slate-300 max-w-[260px] truncate">
                    {{ api.baseUrl }}
                  </td>
                  <td class="px-4 py-3 text-right text-slate-300">{{ api.timeoutMs }} ms</td>
                  <td class="px-4 py-3 text-right text-slate-300">
                    {{ api.cacheTtlSeconds ? api.cacheTtlSeconds + ' s' : 'tắt' }}
                  </td>
                  <td class="px-4 py-3 text-right text-slate-300">
                    {{ api.rateLimitPerMinute }}/phút
                  </td>
                  <td class="px-4 py-3 text-right whitespace-nowrap">
                    <span
                      class="px-2 py-0.5 rounded text-[10px] font-semibold mr-2"
                      [class]="
                        api.isActive
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-slate-700 text-slate-300'
                      "
                    >
                      {{ api.isActive ? 'ACTIVE' : 'PAUSED' }}
                    </span>
                    <ng-container *appHasPermission="'upstream:write'">
                      <button
                        (click)="openEdit(api)"
                        class="text-xs text-slate-300 hover:text-white mr-2"
                      >
                        Sửa
                      </button>
                      <button
                        (click)="toggle(api)"
                        class="text-xs text-amber-300 hover:text-amber-200 mr-2"
                      >
                        {{ api.isActive ? 'Tạm dừng' : 'Bật' }}
                      </button>
                      <button
                        (click)="remove(api)"
                        class="text-xs text-rose-400 hover:text-rose-300"
                      >
                        Xóa
                      </button>
                    </ng-container>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (formOpen()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
        >
          <form
            [formGroup]="form"
            (ngSubmit)="save()"
            class="glass-panel w-full max-w-lg rounded-2xl border border-slate-700 p-6 space-y-4"
          >
            <h2 class="text-lg font-bold text-white">
              {{ editingId() ? 'Sửa API' : 'Thêm API upstream' }}
            </h2>

            <label class="block text-xs text-slate-300">
              Tên hiển thị
              <input
                formControlName="name"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              />
            </label>
            <label class="block text-xs text-slate-300">
              Slug (dùng trong URL)
              <input
                formControlName="slug"
                placeholder="fx-rates"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
              />
              @if (form.controls.slug.touched && form.controls.slug.invalid) {
                <span class="text-rose-400">Chỉ gồm chữ thường, số và dấu gạch ngang</span>
              }
            </label>
            <label class="block text-xs text-slate-300">
              Base URL của upstream
              <input
                formControlName="baseUrl"
                placeholder="https://api.example.com/v1"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
              />
              <span class="text-slate-500"
                >Địa chỉ nội bộ (127.0.0.1, 10.x, 169.254.x...) sẽ bị từ chối.</span
              >
            </label>
            <div class="grid grid-cols-3 gap-3">
              <label class="block text-xs text-slate-300">
                Timeout (ms)
                <input
                  type="number"
                  formControlName="timeoutMs"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </label>
              <label class="block text-xs text-slate-300">
                Cache GET (s)
                <input
                  type="number"
                  formControlName="cacheTtlSeconds"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </label>
              <label class="block text-xs text-slate-300">
                Giới hạn/phút
                <input
                  type="number"
                  formControlName="rateLimitPerMinute"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </label>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="formOpen.set(false)"
                class="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                [disabled]="form.invalid || saving()"
                class="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                {{ saving() ? 'Đang lưu...' : 'Lưu' }}
              </button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
})
export class UpstreamApisPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly gateway = inject(GatewayApiService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly editingId = signal<string | null>(null);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    slug: ['', [Validators.required, Validators.pattern(SLUG_PATTERN)]],
    baseUrl: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/)]],
    timeoutMs: [5000, [Validators.required, Validators.min(100), Validators.max(30000)]],
    cacheTtlSeconds: [0, [Validators.required, Validators.min(0)]],
    rateLimitPerMinute: [600, [Validators.required, Validators.min(1)]],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.gateway.listApis().subscribe({
      next: (apis) => {
        this.apis.set(apis);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.detail ?? 'Không tải được danh sách API');
        this.loading.set(false);
      },
    });
  }

  gatewayUrl(api: UpstreamApi): string {
    return this.gateway.gatewayUrl(this.auth.organization()?.slug ?? '', api.slug);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset();
    this.formOpen.set(true);
  }

  openEdit(api: UpstreamApi): void {
    this.editingId.set(api.id);
    this.form.setValue({
      name: api.name,
      slug: api.slug,
      baseUrl: api.baseUrl,
      timeoutMs: api.timeoutMs,
      cacheTtlSeconds: api.cacheTtlSeconds,
      rateLimitPerMinute: api.rateLimitPerMinute,
    });
    this.formOpen.set(true);
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    const id = this.editingId();
    const request$ = id
      ? this.gateway.updateApi(id, this.form.getRawValue())
      : this.gateway.createApi(this.form.getRawValue());
    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.toast.success(id ? 'Đã cập nhật API' : 'Đã thêm API');
        this.load();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.toast.error(err.error?.detail ?? 'Không lưu được API');
      },
    });
  }

  toggle(api: UpstreamApi): void {
    this.gateway.updateApi(api.id, { isActive: !api.isActive }).subscribe({
      next: (updated) =>
        this.apis.update((list) => list.map((a) => (a.id === api.id ? { ...a, ...updated } : a))),
      error: (err: HttpErrorResponse) => this.toast.error(err.error?.detail ?? 'Thao tác thất bại'),
    });
  }

  remove(api: UpstreamApi): void {
    if (!confirm(`Xóa API "${api.name}"? Các request tới ${api.gatewayPath} sẽ trả về 404.`))
      return;
    this.gateway.deleteApi(api.id).subscribe({
      next: () => {
        this.apis.update((list) => list.filter((a) => a.id !== api.id));
        this.toast.success('Đã xóa API');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error(err.error?.detail ?? 'Không xóa được API'),
    });
  }

  copy(text: string): void {
    void navigator.clipboard.writeText(text);
    this.toast.info('Đã sao chép URL');
  }
}
