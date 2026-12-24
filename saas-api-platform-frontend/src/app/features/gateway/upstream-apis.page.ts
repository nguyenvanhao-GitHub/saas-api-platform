import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { GatewayApiService } from './gateway-api.service';
import { UpstreamApi } from '../../core/models';
import { TranslationService } from '../../core/services/translation.service';
import { DialogComponent } from '../../core/components/dialog.component';
import { LoadStateComponent } from '../../core/components/load-state.component';
import { CardTableDirective } from '../../core/directives/card-table.directive';
import { ClipboardService } from '../../core/services/clipboard.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { loader } from '../../core/utils/loader';
import { Action } from '../../core/utils/action';

@Component({
  selector: 'app-upstream-apis-page',
  standalone: true,
  imports: [
    CardTableDirective,
    DialogComponent,
    HasPermissionDirective,
    LoadStateComponent,
    ReactiveFormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('apis.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">
            {{ i18n.t('apis.subtitle_org') }}
            <span class="font-mono text-brand-300">{{ auth.organization()?.slug }}</span> ·
            {{ i18n.t('apis.subtitle_proxy') }}
            <span class="font-mono">/gw/{{ auth.organization()?.slug }}/&lt;slug&gt;/...</span>
          </p>
        </div>
        <button
          *appHasPermission="'upstream:write'"
          (click)="openCreate()"
          class="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20"
        >
          {{ i18n.t('apis.add_btn') }}
        </button>
      </div>

      <app-load-state [of]="apisLoad" (retry)="load()">
        @if (apis().length === 0) {
          <div class="glass-panel p-10 rounded-2xl border border-slate-800 text-center">
            <p class="text-slate-300 font-semibold">{{ i18n.t('apis.empty_title') }}</p>
            <p class="text-sm text-slate-400 mt-1">
              {{ i18n.t('apis.empty_hint') }}
            </p>
          </div>
        } @else {
          <div appCardTable class="glass-panel rounded-2xl border border-slate-800 overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="text-xs text-slate-400 uppercase border-b border-slate-800">
                <tr>
                  <th class="text-left px-4 py-3">{{ i18n.t('apis.th_api') }}</th>
                  <th class="text-left px-4 py-3">{{ i18n.t('apis.th_path') }}</th>
                  <th class="text-left px-4 py-3">{{ i18n.t('apis.th_upstream') }}</th>
                  <th class="text-right px-4 py-3">{{ i18n.t('apis.th_timeout') }}</th>
                  <th class="text-right px-4 py-3">{{ i18n.t('apis.th_cache') }}</th>
                  <th class="text-right px-4 py-3">{{ i18n.t('apis.th_limit') }}</th>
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
                        (click)="clipboard.copy(gatewayUrl(api), i18n.t('common.url_copied'))"
                        class="min-h-8 text-right sm:text-left font-mono text-xs text-brand-300 hover:text-brand-200"
                        [title]="i18n.t('common.copy_url')"
                      >
                        {{ api.gatewayPath }}
                      </button>
                    </td>
                    <td class="px-4 py-3 font-mono text-xs text-slate-300 max-w-[260px] truncate">
                      {{ api.baseUrl }}
                    </td>
                    <td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
                      {{ api.timeoutMs }} ms
                    </td>
                    <td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
                      {{ api.cacheTtlSeconds ? api.cacheTtlSeconds + ' s' : i18n.t('common.off') }}
                    </td>
                    <td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
                      {{ i18n.t('common.per_min', { n: api.rateLimitPerMinute }) }}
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
                        {{ i18n.t(api.isActive ? 'keys.status_active' : 'keys.status_paused') }}
                      </span>
                      <ng-container *appHasPermission="'upstream:write'">
                        <button
                          (click)="openEdit(api)"
                          class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
                        >
                          {{ i18n.t('common.edit') }}
                        </button>
                        <button
                          (click)="toggle(api)"
                          [disabled]="changing.busy()"
                          class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-amber-300 hover:text-amber-200 hover:bg-slate-800 disabled:opacity-50"
                        >
                          {{ api.isActive ? i18n.t('common.pause') : i18n.t('common.enable') }}
                        </button>
                        <button
                          (click)="remove(api)"
                          [disabled]="changing.busy()"
                          class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-rose-400 hover:text-rose-300 hover:bg-slate-800 disabled:opacity-50"
                        >
                          {{ i18n.t('btn.delete') }}
                        </button>
                      </ng-container>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </app-load-state>

      @if (formOpen()) {
        <app-dialog
          [heading]="i18n.t(editingId() ? 'apis.edit_title' : 'apis.create_title')"
          (closed)="formOpen.set(false)"
          [busy]="saving.busy()"
        >
          <form [formGroup]="form" ngNativeValidate (ngSubmit)="save()" class="space-y-4">
            <label class="field-label">
              {{ i18n.t('apis.field_name') }}
              <input formControlName="name" required minlength="2" maxlength="120" class="field" />
            </label>
            <label class="field-label">
              {{ i18n.t('apis.field_slug') }}
              <input
                formControlName="slug"
                required
                minlength="2"
                maxlength="64"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                [title]="i18n.t('apis.slug_hint')"
                placeholder="fx-rates"
                class="field font-mono"
              />
              <span class="block text-slate-400 font-normal">{{ i18n.t('apis.slug_hint') }}</span>
            </label>
            <label class="field-label">
              {{ i18n.t('apis.field_base_url') }}
              <input
                type="url"
                formControlName="baseUrl"
                required
                maxlength="500"
                pattern="https?://.+"
                [title]="i18n.t('apis.base_url_hint')"
                placeholder="https://api.example.com/v1"
                class="field font-mono"
              />
              <span class="block text-slate-400 font-normal">{{
                i18n.t('apis.base_url_hint')
              }}</span>
            </label>
            <div class="grid grid-cols-3 gap-3">
              <label class="field-label">
                {{ i18n.t('apis.field_timeout') }}
                <input
                  type="number"
                  formControlName="timeoutMs"
                  required
                  min="100"
                  max="30000"
                  step="1"
                  class="field"
                />
              </label>
              <label class="field-label">
                {{ i18n.t('apis.field_cache') }}
                <input
                  type="number"
                  formControlName="cacheTtlSeconds"
                  required
                  min="0"
                  max="86400"
                  step="1"
                  class="field"
                />
              </label>
              <label class="field-label">
                {{ i18n.t('apis.field_limit') }}
                <input
                  type="number"
                  formControlName="rateLimitPerMinute"
                  required
                  min="1"
                  max="100000"
                  step="1"
                  class="field"
                />
              </label>
            </div>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                (click)="formOpen.set(false)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ i18n.t('btn.cancel') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-main">
                {{ saving.busy() ? i18n.t('common.saving') : i18n.t('common.save') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }
    </div>
  `,
})
export class UpstreamApisPage implements OnInit {
  protected readonly i18n = inject(TranslationService);
  protected readonly auth = inject(AuthService);
  protected readonly clipboard = inject(ClipboardService);
  private readonly gateway = inject(GatewayApiService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly apisLoad = loader();
  protected readonly formOpen = signal(false);
  protected readonly saving = new Action();
  protected readonly changing = new Action();
  protected readonly editingId = signal<string | null>(null);

  protected readonly form = this.fb.group({
    name: '',
    slug: '',
    baseUrl: '',
    timeoutMs: 5000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 600,
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.apisLoad.run(this.gateway.listApis(), (apis) => this.apis.set(apis));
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
    const id = this.editingId();
    const request$ = id
      ? this.gateway.updateApi(id, this.form.getRawValue())
      : this.gateway.createApi(this.form.getRawValue());
    this.saving.run(request$, {
      next: () => {
        this.formOpen.set(false);
        this.toast.success(this.i18n.t(id ? 'apis.updated' : 'apis.created'));
        this.load();
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('apis.save_failed')),
    });
  }

  toggle(api: UpstreamApi): void {
    this.changing.run(this.gateway.updateApi(api.id, { isActive: !api.isActive }), {
      next: (updated) =>
        this.apis.update((list) => list.map((a) => (a.id === api.id ? { ...a, ...updated } : a))),
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('common.action_failed')),
    });
  }

  async remove(api: UpstreamApi): Promise<void> {
    const question = this.i18n.t('apis.confirm_delete', {
      name: api.name,
      path: api.gatewayPath ?? '',
    });
    if (!(await this.confirm.ask(question, this.i18n.t('btn.delete')))) return;
    this.changing.run(this.gateway.deleteApi(api.id), {
      next: () => {
        this.apis.update((list) => list.filter((a) => a.id !== api.id));
        this.toast.success(this.i18n.t('apis.deleted'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('apis.delete_failed')),
    });
  }
}
