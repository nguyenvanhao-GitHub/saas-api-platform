import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { ApiKeyItem, CreatedApiKey } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';
import { GatewayApiService } from './gateway-api.service';
import { UpstreamApi } from './gateway.models';

@Component({
  selector: 'app-api-keys-page',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">API keys</h1>
          <p class="text-sm text-slate-400 mt-1">
            Key thuộc về tổ chức. Hệ thống chỉ lưu bản băm SHA-256, nên key đầy đủ chỉ hiển thị một
            lần khi tạo.
          </p>
        </div>
        <button
          *appHasPermission="'apikey:write'"
          (click)="openCreate()"
          class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20"
        >
          + Tạo key
        </button>
      </div>

      @if (loading()) {
        <div class="h-40 rounded-2xl bg-slate-800/50 animate-pulse"></div>
      } @else if (keys().length === 0) {
        <div
          class="glass-panel p-10 rounded-2xl border border-slate-800 text-center text-slate-300"
        >
          Chưa có API key nào.
        </div>
      } @else {
        <div class="glass-panel rounded-2xl border border-slate-800 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-xs text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th class="text-left px-4 py-3">Tên</th>
                <th class="text-left px-4 py-3">Key</th>
                <th class="text-left px-4 py-3">Phạm vi</th>
                <th class="text-right px-4 py-3">Giới hạn</th>
                <th class="text-left px-4 py-3">Dùng lần cuối</th>
                <th class="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              @for (key of keys(); track key.id) {
                <tr class="border-b border-slate-800/60 last:border-0">
                  <td class="px-4 py-3">
                    <div class="font-semibold text-white">{{ key.keyName }}</div>
                    <div class="text-xs text-slate-500">{{ key.createdBy }}</div>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs text-slate-300">{{ key.maskedKey }}</td>
                  <td class="px-4 py-3 text-xs text-slate-300">
                    {{ key.allowedApis.length ? key.allowedApis.join(', ') : 'Tất cả API' }}
                  </td>
                  <td class="px-4 py-3 text-right text-slate-300">
                    {{ key.rateLimitPerMinute }}/phút
                  </td>
                  <td class="px-4 py-3 text-xs text-slate-400">
                    {{ key.lastUsedAt ? (key.lastUsedAt | date: 'dd/MM HH:mm') : 'Chưa dùng' }}
                  </td>
                  <td class="px-4 py-3 text-right whitespace-nowrap">
                    <span
                      class="px-2 py-0.5 rounded text-[10px] font-semibold mr-2"
                      [class]="
                        key.isActive
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-slate-700 text-slate-300'
                      "
                    >
                      {{ key.isActive ? 'ACTIVE' : 'PAUSED' }}
                    </span>
                    <ng-container *appHasPermission="'apikey:write'">
                      <button
                        (click)="toggle(key)"
                        class="text-xs text-amber-300 hover:text-amber-200 mr-2"
                      >
                        {{ key.isActive ? 'Tạm dừng' : 'Bật lại' }}
                      </button>
                      <button
                        (click)="revoke(key)"
                        class="text-xs text-rose-400 hover:text-rose-300"
                      >
                        Thu hồi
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
            (ngSubmit)="create()"
            class="glass-panel w-full max-w-lg rounded-2xl border border-slate-700 p-6 space-y-4"
          >
            <h2 class="text-lg font-bold text-white">Tạo API key</h2>
            <label class="block text-xs text-slate-300">
              Tên key
              <input
                formControlName="keyName"
                placeholder="Production backend"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              />
            </label>

            <div class="text-xs text-slate-300">
              Được gọi API nào (bỏ trống = tất cả)
              <div class="mt-2 flex flex-wrap gap-2">
                @for (api of apis(); track api.id) {
                  <button
                    type="button"
                    (click)="toggleScope(api.slug)"
                    class="px-3 py-1 rounded-lg border text-xs font-mono"
                    [class]="
                      scopes().includes(api.slug)
                        ? 'border-brand-500 bg-brand-600/20 text-brand-200'
                        : 'border-slate-700 text-slate-400'
                    "
                  >
                    {{ api.slug }}
                  </button>
                }
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <label class="block text-xs text-slate-300">
                Giới hạn/phút
                <input
                  type="number"
                  formControlName="rateLimitPerMinute"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </label>
              <label class="block text-xs text-slate-300">
                Hết hạn (tuỳ chọn)
                <input
                  type="date"
                  formControlName="expiresAt"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </label>
            </div>
            <label class="block text-xs text-slate-300">
              IP được phép (CIDR, phân cách bằng dấu phẩy, tuỳ chọn)
              <input
                formControlName="ipWhitelist"
                placeholder="203.0.113.0/24"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
              />
            </label>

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
                Tạo key
              </button>
            </div>
          </form>
        </div>
      }

      @if (created(); as key) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
        >
          <div
            class="glass-panel w-full max-w-lg rounded-2xl border border-amber-500/40 p-6 space-y-4"
          >
            <h2 class="text-lg font-bold text-white">Lưu key ngay bây giờ</h2>
            <p class="text-sm text-amber-200">
              Đây là lần duy nhất key được hiển thị. Hệ thống chỉ giữ bản băm, nên không ai (kể cả
              quản trị viên) xem lại được.
            </p>
            <div class="flex items-center gap-2">
              <code
                class="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-emerald-300 break-all"
                >{{ key.apiKey }}</code
              >
              <button
                (click)="copyKey(key.apiKey)"
                class="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs"
              >
                Sao chép
              </button>
            </div>
            <div class="flex justify-end">
              <button
                (click)="created.set(null)"
                class="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                Tôi đã lưu key
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class ApiKeysPage implements OnInit {
  private readonly gateway = inject(GatewayApiService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly keys = signal<ApiKeyItem[]>([]);
  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly loading = signal(true);
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly scopes = signal<string[]>([]);
  protected readonly created = signal<CreatedApiKey | null>(null);

  protected readonly form = this.fb.group({
    keyName: ['', [Validators.required, Validators.maxLength(100)]],
    rateLimitPerMinute: [60, [Validators.required, Validators.min(1)]],
    expiresAt: [''],
    ipWhitelist: [''],
  });

  ngOnInit(): void {
    this.load();
    this.gateway
      .listApis()
      .subscribe({ next: (apis) => this.apis.set(apis), error: () => undefined });
  }

  load(): void {
    this.loading.set(true);
    this.gateway.listKeys().subscribe({
      next: (keys) => {
        this.keys.set(keys);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.form.reset();
    this.scopes.set([]);
    this.formOpen.set(true);
  }

  toggleScope(slug: string): void {
    this.scopes.update((list) =>
      list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug],
    );
  }

  create(): void {
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.gateway
      .createKey({
        keyName: value.keyName,
        rateLimitPerMinute: value.rateLimitPerMinute,
        allowedApis: this.scopes(),
        ipWhitelist: value.ipWhitelist || undefined,
        expiresAt: value.expiresAt ? new Date(value.expiresAt).toISOString() : undefined,
      })
      .subscribe({
        next: (key) => {
          this.saving.set(false);
          this.formOpen.set(false);
          this.created.set(key);
          this.keys.update((list) => [key, ...list]);
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.error(err.error?.detail ?? 'Không tạo được key');
        },
      });
  }

  toggle(key: ApiKeyItem): void {
    this.gateway.toggleKey(key.id).subscribe({
      next: (updated) =>
        this.keys.update((list) => list.map((k) => (k.id === key.id ? updated : k))),
      error: (err: HttpErrorResponse) => this.toast.error(err.error?.detail ?? 'Thao tác thất bại'),
    });
  }

  revoke(key: ApiKeyItem): void {
    if (
      !confirm(`Thu hồi key "${key.keyName}"? Mọi request dùng key này sẽ bị từ chối ngay lập tức.`)
    )
      return;
    this.gateway.revokeKey(key.id).subscribe({
      next: () => {
        this.keys.update((list) => list.filter((k) => k.id !== key.id));
        this.toast.success('Đã thu hồi key');
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error(err.error?.detail ?? 'Không thu hồi được key'),
    });
  }

  copyKey(key: string): void {
    void navigator.clipboard.writeText(key);
    this.toast.info('Đã sao chép key');
  }
}
