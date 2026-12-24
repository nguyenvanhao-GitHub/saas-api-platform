import { Component, inject, signal, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TranslationService } from '../../core/services/translation.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AccessIconComponent } from './access-icon.component';

@Component({
  selector: 'app-recovery',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, AccessIconComponent],
  templateUrl: './recovery.component.html',
})
export class RecoveryComponent implements OnDestroy {
  readonly i18n = inject(TranslationService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  readonly step = signal<'email' | 'code' | 'done'>('email');
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly seconds = signal(0);
  private timer?: ReturnType<typeof setInterval>;
  fromLink = false;
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(64)]],
    token: ['', [Validators.required, Validators.pattern(/^[a-f0-9]{64}$/)]],
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/)]],
    confirm: ['', Validators.required],
  });
  constructor() {
    const token = inject(ActivatedRoute).snapshot.fragment;
    const email = history.state?.email;
    if (typeof email === 'string') this.form.controls.email.setValue(email);
    if (token) {
      history.replaceState({}, '', location.pathname);
      if (/^[a-f0-9]{64}$/.test(token)) {
        this.form.controls.token.setValue(token);
        this.fromLink = true;
        this.step.set('code');
      } else this.error.set(this.i18n.t('mail.error'));
    }
  }
  request() {
    const email = this.form.controls.email;
    if (this.busy() || this.seconds()) return;
    if (email.invalid) {
      this.error.set(this.i18n.t('access.invalidEmail'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.http
      .post(environment.apiBaseUrl + '/auth/forgot-password', { email: email.value.trim() })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.step.set('code');
          this.form.controls.token.reset();
          this.seconds.set(60);
          clearInterval(this.timer);
          this.timer = setInterval(() => {
            this.seconds.update((n) => n - 1);
            if (!this.seconds()) clearInterval(this.timer);
          }, 1000);
        },
        error: (error: unknown) =>
          this.error.set(this.toast.reason(error, this.i18n.t('access.unavailable'))),
      });
  }
  reset() {
    if (this.busy()) return;
    const { token, password, confirm } = this.form.controls;
    token.setValue(token.value.trim());
    if (token.invalid || password.invalid || password.value !== confirm.value) {
      this.error.set(
        this.i18n.t(
          token.invalid
            ? 'mail.error'
            : password.invalid
              ? 'profile.password_rule'
              : 'profile.password_mismatch',
        ),
      );
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.http
      .post(environment.apiBaseUrl + '/auth/reset-password', {
        token: token.value,
        password: password.value,
      })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.form.reset();
          this.auth.clearSession();
          clearInterval(this.timer);
          this.step.set('done');
        },
        error: (error: unknown) =>
          this.error.set(this.toast.reason(error, this.i18n.t('mail.error'))),
      });
  }
  startOver() {
    clearInterval(this.timer);
    this.seconds.set(0);
    this.error.set('');
    this.visible.set(false);
    this.form.reset({ email: this.form.controls.email.value });
    this.fromLink = false;
    this.step.set('email');
  }
  ngOnDestroy() {
    clearInterval(this.timer);
  }
}
