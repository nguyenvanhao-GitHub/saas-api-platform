import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgModel } from '@angular/forms';
import { switchMap } from 'rxjs';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { MemberRole, Team, TeamMember } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LocalizedNumberPipe } from '../../../core/pipes/localized-number.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TeamService } from '../../../core/services/team.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

/** The active organization: its name, its people and what each of them may do. */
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
    LocalizedNumberPipe,
  ],
  template: `
    <div class="space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('teams.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">{{ t('teams.subtitle') }}</p>
        </div>

        <button
          *appHasPermission="'member:manage'"
          type="button"
          (click)="showInviteModal.set(true)"
          class="btn-main shrink-0 whitespace-nowrap"
        >
          {{ t('teams.invite_btn') }}
        </button>
      </div>

      @if (org(); as team) {
        <div
          class="glass-panel p-6 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div class="flex items-center gap-4 min-w-0">
            <div
              aria-hidden="true"
              class="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center font-bold text-white text-lg shadow-lg shadow-brand-500/20"
            >
              {{ team.name.charAt(0) }}
            </div>
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white break-words">{{ team.name }}</h2>
              <p class="text-xs text-slate-400 font-mono break-all">
                {{ t('teams.slug') }} <span class="text-brand-400">{{ team.slug }}</span>
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 font-mono text-xs font-semibold"
            >
              {{ t('teams.member_count', { n: (team.members.length | appNumber) }) }}
            </span>
            <button
              *appHasPermission="'org:update'"
              type="button"
              (click)="newName = team.name; renaming.set(true)"
              class="btn-quiet"
            >
              {{ t('teams.rename') }}
            </button>
            @if (!isOwner()) {
              <button
                type="button"
                (click)="leave(team)"
                [disabled]="changing.busy()"
                class="btn-danger"
              >
                {{ t('teams.leave') }}
              </button>
            }
          </div>
        </div>
      }

      @if (renaming()) {
        <app-dialog
          [heading]="t('teams.rename')"
          (closed)="renaming.set(false)"
          width="28rem"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="rename()" class="space-y-4">
            <label class="field-label">
              {{ t('org.name') }}
              <input
                name="name"
                required
                minlength="2"
                maxlength="120"
                [(ngModel)]="newName"
                class="field"
              />
              <span class="block text-slate-400 font-normal">{{ t('teams.rename_hint') }}</span>
            </label>
            <div class="flex items-center justify-end gap-3">
              <button
                type="button"
                (click)="renaming.set(false)"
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

      @if (showInviteModal()) {
        <app-dialog
          [heading]="t('teams.invite_btn')"
          (closed)="showInviteModal.set(false)"
          width="28rem"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="sendInvite()" class="space-y-4">
            <label class="field-label">
              {{ t('teams.field_email') }}
              <input
                type="email"
                name="email"
                required
                maxlength="64"
                autocomplete="off"
                [(ngModel)]="inviteEmail"
                placeholder="colleague@company.com"
                class="field"
              />
            </label>
            <label class="field-label">
              {{ t('teams.field_role') }}
              <select name="role" [(ngModel)]="inviteRole" class="field">
                @for (role of assignableRoles; track role) {
                  <option [value]="role">
                    {{ t('role.' + role) }} – {{ t('role_hint.' + role) }}
                  </option>
                }
              </select>
            </label>
            <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                (click)="showInviteModal.set(false)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ t('btn.cancel') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-main">
                {{ t('teams.btn_send_invite') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }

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
                          aria-hidden="true"
                          class="w-8 h-8 shrink-0 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-300 text-xs font-mono"
                        >
                          {{ (m.user?.fullName || m.invitedEmail).charAt(0).toUpperCase() }}
                        </div>
                        <div class="min-w-0">
                          <span class="block"
                            >{{ m.user?.fullName || t('teams.not_registered') }}
                            @if (isMe(m)) {
                              <span class="font-normal text-slate-400">{{ t('teams.you') }}</span>
                            }
                          </span>
                          <span class="block text-[11px] font-mono text-slate-400 break-all">{{
                            emailOf(m)
                          }}</span>
                        </div>
                      </div>
                    </td>
                    <td class="py-4 px-6">
                      @if (canChange(m)) {
                        <select
                          #menu="ngModel"
                          [ngModel]="m.role"
                          [disabled]="changing.busy()"
                          [attr.aria-label]="t('teams.role_of', { email: emailOf(m) })"
                          (ngModelChange)="changeRole(m, $event, menu)"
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
                    <td class="py-4 px-6">
                      @if (canChange(m)) {
                        <div class="flex flex-wrap justify-end gap-2">
                          @if (m.status === 'PENDING') {
                            <button
                              type="button"
                              (click)="resend(m)"
                              [disabled]="changing.busy()"
                              class="btn-quiet"
                            >
                              {{ t('teams.resend') }}
                            </button>
                          } @else if (isOwner()) {
                            <button
                              type="button"
                              (click)="makeOwner(m)"
                              [disabled]="changing.busy()"
                              class="btn-quiet"
                            >
                              {{ t('teams.make_owner') }}
                            </button>
                          }
                          <button
                            type="button"
                            (click)="removeMember(m)"
                            [disabled]="changing.busy()"
                            class="btn-danger"
                          >
                            {{
                              t(m.status === 'PENDING' ? 'teams.withdraw' : 'teams.remove_title')
                            }}
                          </button>
                        </div>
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
  private readonly teamService = inject(TeamService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly auth = inject(AuthService);
  protected readonly t = inject(TranslationService).t;

  readonly org = signal<Team | null>(null);
  readonly showInviteModal = signal(false);
  protected readonly renaming = signal(false);
  protected readonly orgLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  inviteEmail = '';
  inviteRole: MemberRole = 'DEVELOPER';
  protected newName = '';

  protected readonly assignableRoles: MemberRole[] = ['ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER'];
  protected readonly isOwner = computed(() => this.auth.organization()?.role === 'OWNER');

  ngOnInit(): void {
    this.loadOrg();
  }

  protected loadOrg(): void {
    this.orgLoad.run(this.teamService.getTeam(), (res) => this.org.set(res.data));
  }

  protected emailOf(member: TeamMember): string {
    return member.user?.email ?? member.invitedEmail;
  }

  protected isMe(member: TeamMember): boolean {
    return !!member.user && member.user.id === this.auth.currentUser()?.userId;
  }

  /** Nobody changes the owner, and people leave instead of removing themselves. */
  protected canChange(member: TeamMember): boolean {
    return member.role !== 'OWNER' && !this.isMe(member) && this.auth.can('member:manage');
  }

  sendInvite(): void {
    const invitation = { email: this.inviteEmail.trim(), role: this.inviteRole };
    this.saving.run(this.teamService.inviteMember(invitation), {
      next: () => {
        this.showInviteModal.set(false);
        this.inviteEmail = '';
        this.done('teams.invited');
      },
      error: this.failed('teams.invite_failed'),
    });
  }

  protected resend(member: TeamMember): void {
    const invitation = { email: member.invitedEmail, role: member.role };
    this.changing.run(this.teamService.inviteMember(invitation), {
      next: () => this.toast.success(this.t('teams.invited')),
      error: this.failed('teams.invite_failed'),
    });
  }

  protected rename(): void {
    this.saving.run(this.auth.renameOrganization(this.newName.trim()), {
      next: () => {
        this.renaming.set(false);
        this.done('teams.renamed');
      },
      error: this.failed('teams.rename_failed'),
    });
  }

  protected changeRole(member: TeamMember, role: MemberRole, menu: NgModel): void {
    this.changing.run(this.teamService.updateMemberRole(member.id, role), {
      next: () => this.done('teams.role_updated'),
      error: (error: unknown) => {
        this.failed('teams.role_failed')(error);
        // The list did not change, so the menu would go on showing the refused role.
        menu.control.setValue(member.role, { emitViewToModelChange: false });
      },
    });
  }

  protected async removeMember(member: TeamMember): Promise<void> {
    const pending = member.status === 'PENDING';
    const question = pending ? 'teams.confirm_withdraw' : 'teams.confirm_remove';
    const action = pending ? 'teams.withdraw' : 'teams.remove_title';
    if (
      !(await this.confirm.ask(this.t(question, { email: this.emailOf(member) }), this.t(action)))
    )
      return;
    this.changing.run(this.teamService.removeMember(member.id), {
      next: () => this.done(pending ? 'teams.withdrawn' : 'teams.removed'),
      error: this.failed('teams.remove_failed'),
    });
  }

  protected async makeOwner(member: TeamMember): Promise<void> {
    const question = this.t('teams.confirm_owner', { email: this.emailOf(member) });
    if (!(await this.confirm.ask(question, this.t('teams.make_owner')))) return;
    const handOver$ = this.teamService
      .transferOwnership(member.id)
      .pipe(switchMap(() => this.auth.refreshAccessToken()));
    this.changing.run(handOver$, {
      next: () => this.done('teams.owner_changed'),
      error: this.failed('common.action_failed'),
    });
  }

  /** The refresh brings another organization, and the console opens its pages anew (`moved$`). */
  protected async leave(team: Team): Promise<void> {
    const question = this.t('teams.confirm_leave', { name: team.name });
    if (!(await this.confirm.ask(question, this.t('teams.leave')))) return;
    this.changing.run(
      this.teamService.leave().pipe(switchMap(() => this.auth.refreshAccessToken())),
      { error: this.failed('common.action_failed') },
    );
  }

  private done(message: string): void {
    this.toast.success(this.t(message));
    this.loadOrg();
  }

  private failed(message: string): (error: unknown) => void {
    return (error) => this.toast.failure(error, this.t(message));
  }
}
