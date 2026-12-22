import { Component, OnInit, inject, signal } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TeamService } from '../../../core/services/team.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { MemberRole, Organization } from '../../../core/models';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-teams',
  standalone: true,
  imports: [
    CardTableDirective,
    DialogComponent,
    FormsModule,
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedDatePipe,
  ],
  template: `
    <div class="space-y-8">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('teams.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">{{ t('teams.subtitle') }}</p>
        </div>

        <button
          *appHasPermission="'member:manage'"
          (click)="showInviteModal.set(true)"
          class="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all flex items-center justify-center gap-2"
        >
          {{ t('teams.invite_btn') }}
        </button>
      </div>

      <!-- Organization Info Banner -->
      @if (org()) {
        <div
          class="glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div class="flex items-center gap-4">
            <div
              class="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center font-bold text-white text-lg shadow-lg shadow-brand-500/20"
            >
              {{ org()?.name?.charAt(0) || 'O' }}
            </div>
            <div>
              <h3 class="text-base font-bold text-white">{{ org()?.name }}</h3>
              <p class="text-xs text-slate-400 font-mono">
                {{ t('teams.slug') }} <span class="text-brand-400">{{ org()?.slug }}</span>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 font-mono text-xs font-semibold"
            >
              {{ t('teams.member_count', { n: org()?.members?.length || 0 }) }}
            </span>
          </div>
        </div>
      }

      <!-- Invite Modal -->
      @if (showInviteModal()) {
        <app-dialog
          [heading]="t('teams.invite_btn')"
          (closed)="showInviteModal.set(false)"
          width="28rem"
          [busy]="saving.busy()"
        >
          <div>
            <label
              for="invite-inviteEmail"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ t('teams.field_email') }}</label
            >
            <input
              id="invite-inviteEmail"
              [(ngModel)]="inviteEmail"
              placeholder="colleague@company.com"
              class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
            />
          </div>
          <div>
            <label
              for="invite-inviteRole"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ t('teams.field_role') }}</label
            >
            <select
              id="invite-inviteRole"
              [(ngModel)]="inviteRole"
              class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
            >
              <option value="ADMIN">{{ t('teams.role_admin') }}</option>
              <option value="DEVELOPER">{{ t('teams.role_developer') }}</option>
              <option value="SUPPORT">{{ t('teams.role_support') }}</option>
              <option value="VIEWER">{{ t('teams.role_viewer') }}</option>
            </select>
          </div>
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              (click)="showInviteModal.set(false)"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
            >
              {{ t('btn.cancel') }}
            </button>
            <button
              (click)="sendInvite()"
              [disabled]="saving.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              {{ t('teams.btn_send_invite') }}
            </button>
          </div>
        </app-dialog>
      }

      <!-- Members Table -->
      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="orgLoad" (retry)="loadOrg()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ t('teams.th_member') }}</th>
                  <th class="py-3.5 px-6">{{ t('teams.th_role') }}</th>
                  <th class="py-3.5 px-6">{{ t('teams.th_status') }}</th>
                  <th class="py-3.5 px-6">{{ t('teams.th_joined') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ t('teams.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (m of org()?.members; track m.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-semibold text-white">
                      <div class="flex items-center gap-3">
                        <div
                          class="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-300 text-xs font-mono"
                        >
                          {{ (m.user?.fullName || m.invitedEmail).charAt(0).toUpperCase() }}
                        </div>
                        <div>
                          <span class="block">{{
                            m.user?.fullName || t('teams.not_registered')
                          }}</span>
                          <span class="block text-[11px] font-mono text-slate-400">{{
                            m.user?.email || m.invitedEmail
                          }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-6">
                      @if (canManage() && m.role !== 'OWNER') {
                        <select
                          [ngModel]="m.role"
                          [disabled]="changing.busy()"
                          [attr.aria-label]="
                            t('teams.role_of', { email: m.user?.email || m.invitedEmail })
                          "
                          (ngModelChange)="changeRole(m.id, $event)"
                          class="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                        >
                          @for (role of assignableRoles; track role) {
                            <option [value]="role">{{ t('role.' + role) }}</option>
                          }
                        </select>
                      } @else {
                        <span
                          [class]="
                            m.role === 'OWNER'
                              ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                              : m.role === 'ADMIN'
                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                : 'bg-brand-500/10 text-brand-400 border-brand-500/20'
                          "
                          class="px-2.5 py-1 rounded-full font-mono text-[10px] font-bold border"
                        >
                          {{ t('role.' + m.role) }}
                        </span>
                      }
                    </td>
                    <td class="py-4 px-6">
                      <span
                        [class]="
                          m.status === 'ACTIVE'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                        "
                        class="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                      >
                        {{ t('member_status.' + m.status) }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-slate-400 font-mono text-[11px]">
                      {{ m.createdAt | appDate: 'mediumDate' }}
                    </td>
                    <td class="py-4 px-6 text-right">
                      @if (m.role !== 'OWNER' && canManage()) {
                        <button
                          (click)="removeMember(m.id)"
                          [disabled]="changing.busy()"
                          [attr.aria-label]="t('teams.remove_title')"
                          class="disabled:opacity-50 p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 transition-all"
                          [title]="t('teams.remove_title')"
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
                      }
                      @if (m.role === 'OWNER') {
                        <span class="text-[11px] text-slate-500 font-medium">{{
                          t('teams.owner')
                        }}</span>
                      }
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
export class TeamsComponent implements OnInit {
  private teamService = inject(TeamService);
  private toastService = inject(ToastService);
  private confirm = inject(ConfirmService);
  private translationService = inject(TranslationService);
  private auth = inject(AuthService);

  public org = signal<Organization | null>(null);
  public showInviteModal = signal(false);
  protected readonly orgLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  public inviteEmail = '';
  public inviteRole: MemberRole = 'DEVELOPER';

  public readonly assignableRoles: MemberRole[] = ['ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER'];
  public canManage = () => this.auth.can('member:manage');

  public t = (k: string, p?: Record<string, string | number>) => this.translationService.t(k, p);

  ngOnInit(): void {
    this.loadOrg();
  }

  loadOrg(): void {
    this.orgLoad.run(this.teamService.getMyOrganization(), (res) => this.org.set(res.data));
  }

  sendInvite(): void {
    if (!this.inviteEmail.trim()) {
      this.toastService.warning(this.t('teams.email_required'));
      return;
    }

    const invitation = { email: this.inviteEmail.trim(), role: this.inviteRole };
    this.saving.run(this.teamService.inviteMember(invitation), {
      next: () => {
        this.toastService.success(this.t('teams.invited'));
        this.showInviteModal.set(false);
        this.inviteEmail = '';
        this.loadOrg();
      },
      error: (err) => this.toastService.error(err.error?.message || this.t('teams.invite_failed')),
    });
  }

  changeRole(memberId: string, role: MemberRole): void {
    this.changing.run(this.teamService.updateMemberRole(memberId, role), {
      next: () => {
        this.toastService.success(this.t('teams.role_updated'));
        this.loadOrg();
      },
      error: (err) => {
        this.toastService.error(err.error?.message || this.t('teams.role_failed'));
        this.loadOrg();
      },
    });
  }

  async removeMember(memberId: string): Promise<void> {
    if (!(await this.confirm.ask(this.t('teams.confirm_remove'), this.t('teams.remove_title'))))
      return;
    this.changing.run(this.teamService.removeMember(memberId), {
      next: () => {
        this.toastService.success(this.t('teams.removed'));
        this.loadOrg();
      },
      error: (err) => this.toastService.error(err.error?.message || this.t('teams.remove_failed')),
    });
  }
}
