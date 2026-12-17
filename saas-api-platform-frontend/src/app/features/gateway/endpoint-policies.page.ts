import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { CreateEndpointPolicyDto, EndpointPolicy } from '../../core/models';
import { EndpointPolicyService } from '../../core/services/endpoint-policy.service';
import { ToastService } from '../../core/services/toast.service';
import { GatewayApiService } from './gateway-api.service';
import { UpstreamApi } from './gateway.models';

const METHODS = ['*', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

@Component({
  selector: 'app-endpoint-policies-page',
  standalone: true,
  imports: [FormsModule, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">Chính sách endpoint</h1>
          <p class="text-sm text-slate-400 mt-1">
            Áp dụng theo từng API upstream. Pattern dùng <span class="font-mono">*</span> cho một
            đoạn đường dẫn và <span class="font-mono">**</span> cho phần còn lại, ví dụ
            <span class="font-mono">/customers/**</span>.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <select
            [ngModel]="filterApiId()"
            (ngModelChange)="filterApiId.set($event)"
            class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          >
            <option value="">Tất cả API</option>
            @for (api of apis(); track api.id) {
              <option [value]="api.id">{{ api.name }}</option>
            }
          </select>
          <button
            *appHasPermission="'upstream:write'"
            (click)="openCreate()"
            [disabled]="apis().length === 0"
            class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold disabled:opacity-50"
          >
            + Thêm chính sách
          </button>
        </div>
      </div>

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-xs text-slate-400 uppercase border-b border-slate-800">
            <tr>
              <th class="text-left px-4 py-3">API</th>
              <th class="text-left px-4 py-3">Pattern</th>
              <th class="text-center px-4 py-3">Method</th>
              <th class="text-center px-4 py-3">Che PII</th>
              <th class="text-center px-4 py-3">Trạng thái</th>
              <th class="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            @for (policy of visiblePolicies(); track policy.id) {
              <tr class="border-b border-slate-800/60 last:border-0">
                <td class="px-4 py-3 font-mono text-xs text-slate-300">
                  {{ policy.upstreamApi?.slug }}
                </td>
                <td class="px-4 py-3 font-mono text-white">{{ policy.endpointPath }}</td>
                <td class="px-4 py-3 text-center">
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-brand-300"
                    >{{ policy.httpMethod }}</span
                  >
                </td>
                <td class="px-4 py-3 text-center text-xs">
                  {{ policy.isPiiMaskingEnabled ? 'Bật' : 'Tắt' }}
                </td>
                <td class="px-4 py-3 text-center">
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-semibold"
                    [class]="
                      policy.isActive
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-slate-700 text-slate-300'
                    "
                  >
                    {{ policy.isActive ? 'ACTIVE' : 'INACTIVE' }}
                  </span>
                </td>
                <td class="px-4 py-3 text-right whitespace-nowrap">
                  <ng-container *appHasPermission="'upstream:write'">
                    <button
                      (click)="toggle(policy)"
                      class="text-xs text-amber-300 hover:text-amber-200 mr-2"
                    >
                      {{ policy.isActive ? 'Tắt' : 'Bật' }}
                    </button>
                    <button
                      (click)="remove(policy)"
                      class="text-xs text-rose-400 hover:text-rose-300"
                    >
                      Xóa
                    </button>
                  </ng-container>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="px-4 py-10 text-center text-sm text-slate-400">
                  Chưa có chính sách nào.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <div class="glass-panel rounded-2xl border border-slate-800 p-5 space-y-3">
        <h2 class="text-sm font-semibold text-white">Xem trước che dữ liệu PII</h2>
        <p class="text-xs text-slate-400">
          Dán một JSON response mẫu để xem gateway sẽ che email, số điện thoại, số thẻ ra sao.
        </p>
        <div class="grid md:grid-cols-2 gap-3">
          <textarea
            [ngModel]="sample()"
            (ngModelChange)="sample.set($event)"
            rows="7"
            class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
          ></textarea>
          <pre
            class="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-xs font-mono text-emerald-200 overflow-auto"
            >{{ masked() }}</pre>
        </div>
        <button
          (click)="preview()"
          class="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
        >
          Xem trước
        </button>
      </div>

      @if (formOpen()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
        >
          <form
            (ngSubmit)="create()"
            class="glass-panel w-full max-w-md rounded-2xl border border-slate-700 p-6 space-y-4"
          >
            <h2 class="text-lg font-bold text-white">Thêm chính sách</h2>
            <label class="block text-xs text-slate-300">
              API upstream
              <select
                [(ngModel)]="draft.upstreamApiId"
                name="upstreamApiId"
                class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              >
                @for (api of apis(); track api.id) {
                  <option [value]="api.id">{{ api.name }} ({{ api.slug }})</option>
                }
              </select>
            </label>
            <div class="grid grid-cols-[1fr_110px] gap-3">
              <label class="block text-xs text-slate-300">
                Pattern đường dẫn
                <input
                  [(ngModel)]="draft.endpointPath"
                  name="endpointPath"
                  placeholder="/customers/**"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono text-white"
                />
              </label>
              <label class="block text-xs text-slate-300">
                Method
                <select
                  [(ngModel)]="draft.httpMethod"
                  name="httpMethod"
                  class="mt-1 w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                >
                  @for (m of methods; track m) {
                    <option [value]="m">{{ m }}</option>
                  }
                </select>
              </label>
            </div>
            <label class="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" [(ngModel)]="draft.isPiiMaskingEnabled" name="pii" />
              Che dữ liệu PII trong response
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
                [disabled]="!draft.upstreamApiId || !draft.endpointPath.startsWith('/')"
                class="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
})
export class EndpointPoliciesPage implements OnInit {
  private readonly policiesApi = inject(EndpointPolicyService);
  private readonly gateway = inject(GatewayApiService);
  private readonly toast = inject(ToastService);

  protected readonly methods = METHODS;
  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly policies = signal<EndpointPolicy[]>([]);
  protected readonly filterApiId = signal('');
  protected readonly formOpen = signal(false);
  protected readonly sample = signal(
    '{\n  "name": "Nguyen Van A",\n  "email": "a.nguyen@example.com",\n  "phone": "0912345678"\n}',
  );
  protected readonly masked = signal('');
  protected readonly visiblePolicies = computed(() =>
    this.filterApiId()
      ? this.policies().filter((p) => p.upstreamApiId === this.filterApiId())
      : this.policies(),
  );

  protected draft: CreateEndpointPolicyDto = {
    upstreamApiId: '',
    endpointPath: '/',
    httpMethod: '*',
    isPiiMaskingEnabled: true,
  };

  ngOnInit(): void {
    this.gateway
      .listApis()
      .subscribe({ next: (apis) => this.apis.set(apis), error: () => undefined });
    this.load();
  }

  load(): void {
    this.policiesApi
      .getPolicies()
      .subscribe({ next: (policies) => this.policies.set(policies), error: () => undefined });
  }

  openCreate(): void {
    this.draft = {
      upstreamApiId: this.filterApiId() || this.apis()[0]?.id || '',
      endpointPath: '/',
      httpMethod: '*',
      isPiiMaskingEnabled: true,
    };
    this.formOpen.set(true);
  }

  create(): void {
    this.policiesApi.createPolicy(this.draft).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.toast.success('Đã thêm chính sách');
        this.load();
      },
      error: (err: HttpErrorResponse) =>
        this.toast.error(err.error?.detail ?? 'Không lưu được chính sách'),
    });
  }

  toggle(policy: EndpointPolicy): void {
    this.policiesApi.togglePolicy(policy.id).subscribe({
      next: (updated) =>
        this.policies.update((list) =>
          list.map((p) => (p.id === policy.id ? { ...p, isActive: updated.isActive } : p)),
        ),
      error: (err: HttpErrorResponse) => this.toast.error(err.error?.detail ?? 'Thao tác thất bại'),
    });
  }

  remove(policy: EndpointPolicy): void {
    if (!confirm(`Xóa chính sách ${policy.httpMethod} ${policy.endpointPath}?`)) return;
    this.policiesApi.deletePolicy(policy.id).subscribe({
      next: () => this.policies.update((list) => list.filter((p) => p.id !== policy.id)),
      error: (err: HttpErrorResponse) =>
        this.toast.error(err.error?.detail ?? 'Không xóa được chính sách'),
    });
  }

  preview(): void {
    this.policiesApi.previewMask(this.sample()).subscribe({
      next: (result) => {
        try {
          this.masked.set(JSON.stringify(JSON.parse(result.masked), null, 2));
        } catch {
          this.masked.set(result.masked);
        }
      },
      error: () => this.toast.error('Không xem trước được'),
    });
  }
}
