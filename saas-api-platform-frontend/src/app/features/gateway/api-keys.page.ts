import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { ApiKeyItem, CreatedApiKey, UpstreamApi } from '../../core/models';
import { LocalizedDatePipe } from '../../core/pipes/localized-date.pipe';
import { ToastService } from '../../core/services/toast.service';
import { GatewayApiService } from './gateway-api.service';
import { TranslationService } from '../../core/services/translation.service';
import { forkJoin } from 'rxjs';
import { DialogComponent } from '../../core/components/dialog.component';
import { LoadStateComponent } from '../../core/components/load-state.component';
import { CardTableDirective } from '../../core/directives/card-table.directive';
import { ClipboardService } from '../../core/services/clipboard.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { loader } from '../../core/utils/loader';
import { Action } from '../../core/utils/action';
import { HintComponent } from '../../core/components/hint.component';

/** The day of a date in the user's time zone, as a date field wants it. */
const day = (date: string | Date): string => formatDate(date, 'yyyy-MM-dd', 'en-US');

@Component({
  selector: 'app-api-keys-page',
  standalone: true,
  imports: [
    HintComponent,
    CardTableDirective,
    DialogComponent,
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedDatePipe,
    ReactiveFormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight">
            {{ i18n.t('keys.title') }}
          </h1>
          <p class="text-sm text-muted mt-1">
            {{ i18n.t('keys.subtitle') }}
            <app-hint [text]="i18n.t('keys.more')" />
          </p>
        </div>
        <button
          *appHasPermission="'apikey:write'"
          (click)="openCreate()"
          [disabled]="keysLoad.status() !== 'ready'"
          class="btn-main shrink-0 whitespace-nowrap"
        >
          {{ i18n.t('keys.create_btn') }}
        </button>
      </div>

      <app-load-state [of]="keysLoad" (retry)="load()">
        @if (keys().length === 0) {
          <div class="panel p-10 rounded-2xl text-center text-body">
            {{ i18n.t('keys.empty') }}
          </div>
        } @else {
          <div appCardTable class="panel rounded-2xl overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="text-xs text-muted uppercase border-b border-line">
                <tr>
                  <th class="text-left px-4 py-3">{{ i18n.t('keys.th_name') }}</th>
                  <th class="text-left px-4 py-3">{{ i18n.t('keys.th_key') }}</th>
                  <th class="text-left px-4 py-3">{{ i18n.t('keys.th_scope') }}</th>
                  <th class="text-right px-4 py-3">{{ i18n.t('keys.th_limit') }}</th>
                  <th class="text-left px-4 py-3">{{ i18n.t('keys.th_last_used') }}</th>
                  <th class="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                @for (key of keys(); track key.id) {
                  <tr class="border-b border-line last:border-0">
                    <td class="px-4 py-3">
                      <div class="font-semibold text-ink">{{ key.keyName }}</div>
                      <div class="text-xs text-muted">{{ key.createdBy }}</div>
                    </td>
                    <td class="px-4 py-3 text-xs text-body">
                      <div class="font-mono">{{ key.maskedKey }}</div>
                      @if (key.expiresAt) {
                        <div class="text-muted mt-0.5">
                          {{
                            i18n.t('keys.expires_on', {
                              date: (key.expiresAt | appDate: 'mediumDate') ?? '',
                            })
                          }}
                        </div>
                      }
                    </td>
                    <td class="px-4 py-3 text-xs text-body">
                      {{
                        key.allowedApis.length
                          ? key.allowedApis.join(', ')
                          : i18n.t('keys.all_apis')
                      }}
                      @if (key.ipWhitelist) {
                        <div class="text-muted font-mono mt-0.5 break-words">
                          {{ i18n.t('keys.only_from', { ips: key.ipWhitelist }) }}
                        </div>
                      }
                    </td>
                    <td class="px-4 py-3 text-right text-body whitespace-nowrap">
                      {{ i18n.t('common.per_min', { n: key.rateLimitPerMinute }) }}
                    </td>
                    <td class="px-4 py-3 text-xs text-muted">
                      {{
                        key.lastUsedAt
                          ? (key.lastUsedAt | appDate: 'short')
                          : i18n.t('keys.never_used')
                      }}
                    </td>
                    <td class="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        class="px-2 py-0.5 rounded text-[10px] font-semibold mr-2"
                        [class]="
                          isExpired(key)
                            ? 'bg-rose-50 text-rose-700'
                            : key.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-line text-body'
                        "
                      >
                        {{
                          isExpired(key)
                            ? i18n.t('keys.status_expired')
                            : key.isActive
                              ? i18n.t('keys.status_active')
                              : i18n.t('keys.status_paused')
                        }}
                      </span>
                      <ng-container *appHasPermission="'apikey:write'">
                        <button
                          (click)="openEdit(key)"
                          class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-body hover:text-ink hover:bg-soft"
                        >
                          {{ i18n.t('common.edit') }}
                        </button>
                        @if (!isExpired(key)) {
                          <button
                            (click)="toggle(key)"
                            [disabled]="changing.busy()"
                            class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-amber-700 hover:text-amber-800 hover:bg-soft disabled:opacity-50"
                          >
                            {{ key.isActive ? i18n.t('common.pause') : i18n.t('keys.resume') }}
                          </button>
                        }
                        <button
                          (click)="revoke(key)"
                          [disabled]="changing.busy()"
                          class="inline-flex items-center min-h-8 px-2 rounded-lg text-xs text-rose-700 hover:text-rose-800 hover:bg-soft disabled:opacity-50"
                        >
                          {{ i18n.t('keys.revoke') }}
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
          [heading]="i18n.t(editing() ? 'keys.edit_title' : 'keys.modal_title')"
          (closed)="formOpen.set(false)"
          [busy]="saving.busy()"
        >
          <form [formGroup]="form" ngNativeValidate (ngSubmit)="save()" class="space-y-4">
            <label class="field-label">
              {{ i18n.t('keys.field_name') }}
              <input
                formControlName="keyName"
                required
                maxlength="100"
                pattern=".*\\S.*"
                placeholder="Production backend"
                class="field"
              />
            </label>

            <div class="text-xs text-body">
              {{ i18n.t('keys.field_scope') }}
              <div class="mt-2 flex flex-wrap gap-2">
                @for (api of apis(); track api.id) {
                  <button
                    type="button"
                    (click)="toggleScope(api.slug)"
                    [attr.aria-pressed]="scopes().includes(api.slug)"
                    class="px-3 min-h-8 rounded-lg border text-xs font-mono"
                    [class]="
                      scopes().includes(api.slug)
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-edge text-muted'
                    "
                  >
                    {{ api.slug }}
                  </button>
                }
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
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
              <label class="field-label">
                {{ i18n.t('keys.field_expires') }}
                <input type="date" formControlName="expiresAt" [min]="firstDay()" class="field" />
              </label>
            </div>
            <label class="field-label">
              {{ i18n.t('keys.field_ips') }}
              <input
                formControlName="ipWhitelist"
                maxlength="1000"
                pattern="[0-9a-fA-F.:\\/, ]*"
                [title]="i18n.t('keys.ips_hint')"
                placeholder="203.0.113.0/24, 198.51.100.7"
                class="field font-mono"
              />
            </label>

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
                {{ i18n.t(editing() ? 'common.save' : 'keys.submit') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }

      @if (created(); as key) {
        <app-dialog
          [heading]="i18n.t('keys.once_title')"
          (closed)="created.set(null)"
          [dismissible]="false"
        >
          <p class="text-sm text-amber-700">
            {{ i18n.t('keys.once_hint') }}
          </p>
          <div class="flex items-center gap-2">
            <code
              class="flex-1 px-3 py-2 rounded-xl bg-surface border border-edge text-xs text-emerald-700 break-all"
              >{{ key.apiKey }}</code
            >
            <button
              (click)="clipboard.copy(key.apiKey, i18n.t('keys.copied'))"
              class="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs"
            >
              {{ i18n.t('btn.copy') }}
            </button>
          </div>
          <div class="flex justify-end">
            <button
              (click)="created.set(null)"
              class="px-4 py-2 rounded-xl bg-soft text-ink text-xs"
            >
              {{ i18n.t('keys.saved_btn') }}
            </button>
          </div>
        </app-dialog>
      }
    </div>
  `,
})
export class ApiKeysPage implements OnInit {
  protected readonly i18n = inject(TranslationService);
  protected readonly clipboard = inject(ClipboardService);
  private readonly gateway = inject(GatewayApiService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly keys = signal<ApiKeyItem[]>([]);
  protected readonly apis = signal<UpstreamApi[]>([]);
  protected readonly keysLoad = loader();
  protected readonly formOpen = signal(false);
  protected readonly saving = new Action();
  protected readonly changing = new Action();
  protected readonly scopes = signal<string[]>([]);
  protected readonly created = signal<CreatedApiKey | null>(null);
  protected readonly editing = signal<ApiKeyItem | null>(null);
  /** The earliest day the form takes as the last one. */
  protected readonly firstDay = signal('');

  protected readonly form = this.fb.group({
    keyName: [''],
    rateLimitPerMinute: [60],
    expiresAt: [''],
    ipWhitelist: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  /**
   * Both or nothing: without the list of APIs the form would silently offer no
   * scope at all, and the new key would open every API.
   */
  load(): void {
    const page$ = forkJoin([this.gateway.listKeys(), this.gateway.listApis()]);
    this.keysLoad.run(page$, ([keys, apis]) => {
      this.keys.set(keys);
      this.apis.set(apis);
    });
  }

  openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.scopes.set([]);
    this.firstDay.set(day(new Date()));
    this.formOpen.set(true);
  }

  openEdit(key: ApiKeyItem): void {
    this.editing.set(key);
    const expiresAt = key.expiresAt ? day(key.expiresAt) : '';
    this.form.setValue({
      keyName: key.keyName,
      rateLimitPerMinute: key.rateLimitPerMinute,
      expiresAt,
      ipWhitelist: key.ipWhitelist ?? '',
    });
    this.scopes.set(key.allowedApis);
    // An expired key can be renamed without giving it a new date.
    const today = day(new Date());
    this.firstDay.set(expiresAt && expiresAt < today ? expiresAt : today);
    this.formOpen.set(true);
  }

  /** The gateway refuses an expired key even though nobody paused it. */
  isExpired(key: ApiKeyItem): boolean {
    return !!key.expiresAt && new Date(key.expiresAt) <= new Date();
  }

  toggleScope(slug: string): void {
    this.scopes.update((list) =>
      list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug],
    );
  }

  save(): void {
    const { keyName, rateLimitPerMinute, expiresAt, ipWhitelist } = this.form.getRawValue();
    const fields = {
      keyName: keyName.trim(),
      rateLimitPerMinute,
      allowedApis: this.scopes(),
      ipWhitelist: ipWhitelist.trim(),
    };
    // The key works through the whole day that was picked, in the user's time zone.
    const lastMoment = expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null;

    const key = this.editing();
    if (!key) {
      this.saving.run(this.gateway.createKey({ ...fields, expiresAt: lastMoment }), {
        next: (created) => {
          this.formOpen.set(false);
          this.created.set(created);
          this.keys.update((list) => [created, ...list]);
        },
        error: (error: unknown) => this.toast.failure(error, this.i18n.t('keys.create_failed')),
      });
      return;
    }
    // A key made through the API may end at any hour; keep that unless the day changed.
    const sameDay = expiresAt === (key.expiresAt ? day(key.expiresAt) : '');
    const changes = { ...fields, ...(!sameDay && { expiresAt: lastMoment }) };
    this.saving.run(this.gateway.updateKey(key.id, changes), {
      next: (updated) => {
        this.formOpen.set(false);
        this.replace(updated);
        this.toast.success(this.i18n.t('keys.updated'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('keys.update_failed')),
    });
  }

  toggle(key: ApiKeyItem): void {
    this.changing.run(this.gateway.toggleKey(key.id), {
      next: (updated) => this.replace(updated),
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('common.action_failed')),
    });
  }

  async revoke(key: ApiKeyItem): Promise<void> {
    const question = this.i18n.t('keys.confirm_revoke', { name: key.keyName });
    if (!(await this.confirm.ask(question, this.i18n.t('keys.revoke')))) return;
    this.changing.run(this.gateway.revokeKey(key.id), {
      next: () => {
        this.keys.update((list) => list.filter((k) => k.id !== key.id));
        this.toast.success(this.i18n.t('keys.revoked'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('keys.revoke_failed')),
    });
  }

  private replace(key: ApiKeyItem): void {
    this.keys.update((list) => list.map((k) => (k.id === key.id ? key : k)));
  }
}
