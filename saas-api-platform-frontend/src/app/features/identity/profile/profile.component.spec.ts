import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ProfileComponent } from './profile.component';

const user = {
  id: 'u-1',
  email: 'dev@acme.test',
  fullName: 'Dev',
  role: 'USER',
  createdAt: '2026-12-01T00:00:00Z',
};

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), error: jest.fn(), failure: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signIn('first-token');
    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/users/me')).flush({ data: user });
    fixture.detectChanges();
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  const session = (accessToken: string) => ({
    data: { userId: 'u-1', fullName: 'Dev', accessToken, organization: { id: 'o-1' } },
  });
  function signIn(token: string): void {
    TestBed.inject(AuthService).login({ email: '', password: '' }).subscribe();
    http.expectOne((r) => r.url.endsWith('/auth/login')).flush(session(token));
  }
  function type(name: string, value: string): void {
    const field = fixture.nativeElement.querySelector(`[name=${name}]`);
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }
  const submit = (field: string) =>
    fixture.nativeElement
      .querySelector(`[name=${field}]`)
      .form.querySelector('[type=submit]')
      .click();

  it('shows a new name everywhere at once', () => {
    type('fullName', ' Dev Nguyen ');
    submit('fullName');
    const sent = http.expectOne((r) => r.method === 'PUT');
    expect(sent.request.body).toEqual({ fullName: 'Dev Nguyen' });
    sent.flush({ data: { ...user, fullName: 'Dev Nguyen' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2.text-base').textContent).toBe('Dev Nguyen');
    expect(TestBed.inject(AuthService).currentUser()?.fullName).toBe('Dev Nguyen');
  });

  it('stays signed in after the password was changed', () => {
    type('currentPassword', 'Secret123');
    type('newPassword', 'Better1234');
    type('confirmPassword', 'Better123');
    submit('newPassword');
    expect(toast.error).toHaveBeenCalledWith('profile.password_mismatch');

    type('confirmPassword', 'Better1234');
    submit('newPassword');
    http.expectOne((r) => r.url.endsWith('/auth/change-password')).flush(session('second-token'));
    expect(TestBed.inject(AuthService).getToken()).toBe('second-token');
    expect(toast.success).toHaveBeenCalledWith('profile.password_changed_here');
  });

  it('sends no password that the API would refuse', () => {
    type('currentPassword', 'Secret123');
    type('newPassword', 'onlyletters');
    type('confirmPassword', 'onlyletters');
    submit('newPassword');
    http.expectNone((r) => r.url.endsWith('/auth/change-password'));
  });
});
