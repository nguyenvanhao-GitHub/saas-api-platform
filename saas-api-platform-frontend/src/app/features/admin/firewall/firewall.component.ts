import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FirewallScope, FirewallService } from '../../../core/services/firewall.service';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { CreateFirewallDto, IpFirewallRule } from '../../../core/models';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { LocalizedNumberPipe } from '../../../core/pipes/localized-number.pipe';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';
import { HintComponent } from '../../../core/components/hint.component';

@Component({
  selector: 'app-firewall',
  standalone: true,
  imports: [
    HintComponent,
    CardTableDirective,
    DialogComponent,
    FormsModule,
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedNumberPipe,
  ],
  template: `
    <div class="space-y-8">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2">
            <span>{{ t('firewall.title') }}</span>
            <span
              class="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200"
            >
              {{ scope() === 'platform' ? t('firewall.scope_platform') : t('firewall.scope_org') }}
            </span>
          </h1>
          <p class="text-sm text-muted mt-1">
            {{ t('firewall.subtitle') }} <app-hint [text]="t('firewall.more')" />
          </p>
        </div>

        <button
          *appHasPermission="scope() === 'platform' ? 'platform:admin' : 'firewall:write'"
          (click)="showCreateModal.set(true)"
          class="btn-main shrink-0 whitespace-nowrap"
        >
          {{ t('firewall.create_btn') }}
        </button>
      </div>

      <!-- Create Modal -->
      @if (showCreateModal()) {
        <app-dialog
          [heading]="t('firewall.create_btn')"
          (closed)="showCreateModal.set(false)"
          width="28rem"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="createRule()" class="space-y-4">
            <label class="field-label">
              {{ t('firewall.field_action') }}
              <select name="type" [(ngModel)]="newRuleType" class="field">
                <option value="DENY">{{ t('firewall.deny_option') }}</option>
                <option value="ALLOW">{{ t('firewall.allow_option') }}</option>
              </select>
            </label>
            <label class="field-label">
              {{ t('firewall.field_cidr') }}
              <input
                name="cidr"
                required
                maxlength="64"
                pattern="\\s*[0-9a-fA-F.:\\/]+\\s*"
                [title]="t('firewall.cidr_placeholder')"
                [(ngModel)]="newCidr"
                [placeholder]="t('firewall.cidr_placeholder')"
                class="field font-mono"
              />
            </label>
            <label class="field-label">
              {{ t('firewall.field_desc') }}
              <input
                name="description"
                maxlength="255"
                [(ngModel)]="newDesc"
                [placeholder]="t('firewall.desc_placeholder')"
                class="field"
              />
            </label>
            <div class="flex items-center justify-end gap-3 pt-4 border-t border-line">
              <button
                type="button"
                (click)="showCreateModal.set(false)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ t('btn.cancel') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-main">
                {{ t('btn.save') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }

      <!-- Rules Table -->
      <div class="panel rounded-2xl overflow-hidden">
        <app-load-state [of]="rulesLoad" (retry)="loadRules()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-soft border-b border-line text-muted uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ t('firewall.th_rule') }}</th>
                  <th class="py-3.5 px-6">{{ t('firewall.th_cidr') }}</th>
                  <th class="py-3.5 px-6">{{ t('firewall.th_desc') }}</th>
                  <th class="py-3.5 px-6 text-center">{{ t('firewall.th_hits') }}</th>
                  <th class="py-3.5 px-6">{{ t('firewall.th_status') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ t('firewall.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @if (rules().length === 0) {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-muted">
                      {{ t('firewall.empty') }}
                    </td>
                  </tr>
                }
                @for (r of rules(); track r.id) {
                  <tr class="hover:bg-soft transition-all">
                    <td class="py-4 px-6">
                      <span
                        [class]="
                          r.ruleType === 'DENY'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        "
                        class="px-2.5 py-1 rounded-full font-mono text-[10px] font-bold border"
                      >
                        {{ t('rule.' + r.ruleType) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 font-mono font-bold text-ink">{{ r.cidrIp }}</td>
                    <td class="py-4 px-6 text-body">
                      {{ r.description || t('firewall.no_desc') }}
                    </td>
                    <td class="py-4 px-6 text-center font-mono font-bold text-rose-700">
                      {{ t('firewall.hits', { n: r.blockedHits | appNumber }) }}
                    </td>
                    <td class="py-4 px-6">
                      <span
                        [class]="r.isActive ? 'text-emerald-700' : 'text-muted'"
                        class="font-semibold text-xs"
                      >
                        {{ r.isActive ? t('firewall.active') : t('common.off_cap') }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-right space-x-2">
                      <ng-container
                        *appHasPermission="
                          scope() === 'platform' ? 'platform:admin' : 'firewall:write'
                        "
                      >
                        <button
                          (click)="toggleRule(r)"
                          [disabled]="changing.busy()"
                          class="px-2.5 py-1.5 disabled:opacity-50 rounded-lg bg-soft hover:bg-hover text-body text-xs font-semibold transition-all"
                        >
                          {{ r.isActive ? t('common.disable') : t('common.enable') }}
                        </button>
                        <button
                          (click)="deleteRule(r)"
                          [disabled]="changing.busy()"
                          [attr.aria-label]="t('btn.delete')"
                          class="p-1.5 disabled:opacity-50 rounded-lg text-rose-700 hover:bg-rose-100 transition-all"
                          [title]="t('btn.delete')"
                        >
                          <svg
                            class="w-4 h-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </ng-container>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-load-state>
      </div>
    </div>
  `,
})
export class FirewallComponent implements OnInit {
  private firewallService = inject(FirewallService);
  private toastService = inject(ToastService);
  private confirm = inject(ConfirmService);
  private translationService = inject(TranslationService);

  /** Bound from the route's `data.scope`. */
  public scope = input<FirewallScope>('org');
  public rules = signal<IpFirewallRule[]>([]);
  public showCreateModal = signal(false);
  protected readonly rulesLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  public newRuleType: CreateFirewallDto['ruleType'] = 'DENY';
  public newCidr = '';
  public newDesc = '';

  public t = (k: string, p?: Record<string, string | number>) => this.translationService.t(k, p);

  ngOnInit(): void {
    this.loadRules();
  }

  loadRules(): void {
    this.rulesLoad.run(this.firewallService.getAllRules(this.scope()), (res) =>
      this.rules.set(res.data),
    );
  }

  async createRule(): Promise<void> {
    const rule = {
      ruleType: this.newRuleType,
      cidrIp: this.newCidr.trim(),
      description: this.newDesc.trim(),
    };
    if (rule.ruleType === 'ALLOW' && !(await this.mayRestrict(rule.cidrIp))) return;
    this.saving.run(this.firewallService.createRule(this.scope(), rule), {
      next: () => {
        this.toastService.success(this.t('firewall.created'));
        this.showCreateModal.set(false);
        this.newRuleType = 'DENY';
        this.newCidr = '';
        this.newDesc = '';
        this.loadRules();
      },
      error: this.failed('firewall.create_failed'),
    });
  }

  async toggleRule({ id, ruleType, isActive, cidrIp }: IpFirewallRule): Promise<void> {
    if (ruleType === 'ALLOW' && !isActive && !(await this.mayRestrict(cidrIp))) return;
    this.changing.run(this.firewallService.toggleRule(this.scope(), id), {
      next: () => {
        this.toastService.success(this.t('firewall.toggled'));
        this.loadRules();
      },
      error: this.failed('common.action_failed'),
    });
  }

  async deleteRule({ id, cidrIp }: IpFirewallRule): Promise<void> {
    const question = this.t('firewall.confirm_delete', { cidr: cidrIp });
    if (!(await this.confirm.ask(question, this.t('btn.delete')))) return;
    this.changing.run(this.firewallService.deleteRule(this.scope(), id), {
      next: () => {
        this.toastService.success(this.t('firewall.deleted'));
        this.loadRules();
      },
      error: this.failed('common.action_failed'),
    });
  }

  /**
   * The first active "allow" turns the list into the only addresses that get in,
   * so everybody else is refused from then on. That needs a question.
   */
  private async mayRestrict(cidr: string): Promise<boolean> {
    if (this.rules().some((rule) => rule.ruleType === 'ALLOW' && rule.isActive)) return true;
    const question = `firewall.confirm_first_allow_${this.scope()}`;
    return this.confirm.ask(this.t(question, { cidr }), this.t('firewall.restrict'));
  }

  private failed(key: string): (error: unknown) => void {
    return (error) => this.toastService.failure(error, this.t(key));
  }
}
