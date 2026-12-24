import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';
import { EmailActionsComponent } from './email-actions.component';

const CODE = 'ab'.repeat(32);
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('EmailActionsComponent', () => {
  const auth = {
    currentUser: jest.fn(),
    acceptInvitation: jest.fn(),
    verifyEmail: jest.fn(),
    switchOrganization: jest.fn(),
  };

  async function open(url: string, verificationRequired = false) {
    jest.resetAllMocks();
    auth.currentUser.mockReturnValue({ verificationRequired });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'profile', component: EmailActionsComponent },
          { path: '**', children: [] },
        ]),
        { provide: AuthService, useValue: auth },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    const { fixture } = await RouterTestingHarness.create(url);
    await fixture.whenStable();
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      fixture.detectChanges();
      // The last one: a button above the form may choose what the code is for.
      const buttons = [...page.querySelectorAll('button')].reverse();
      buttons.find((b) => b.textContent!.trim() === label)!.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { page, click, field: page.querySelector('input')! };
  }

  it('takes the invitation out of the link, and then opens that organization', async () => {
    const { page, click, field } = await open(`/profile#invite=${CODE}`, true);
    expect(field.value).toBe(CODE);
    // The code works once; it must not stay in the address bar or the history.
    expect(TestBed.inject(Router).url).toBe('/profile');

    auth.acceptInvitation.mockReturnValue(of({ id: 'o-2', name: 'Acme' }));
    await click('mail.invite');
    expect(auth.acceptInvitation).toHaveBeenCalledWith(CODE);
    expect(page.textContent).toContain('mail.joined Acme');

    auth.switchOrganization.mockReturnValue(of({}));
    await click('mail.open_organization Acme');
    expect(auth.switchOrganization).toHaveBeenCalledWith('o-2');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('verifies the address with the code of the other link', async () => {
    const { page, click } = await open(`/profile#verify=${CODE}`, true);
    auth.verifyEmail.mockReturnValue(of(undefined));
    await click('mail.verify');
    expect(auth.verifyEmail).toHaveBeenCalledWith(CODE);
    expect(page.textContent).toContain('mail.verified');
  });

  it('shows what is wrong with a code', async () => {
    const { page, click, field } = await open('/profile');
    // The address is verified, so there is only one thing to enter a code for.
    expect(page.textContent).not.toContain('mail.verify');
    field.value = 'old';
    field.dispatchEvent(new Event('input'));
    auth.acceptInvitation.mockReturnValue(
      throwError(() => ({ status: 400, error: { detail: 'This code has expired' } })),
    );
    await click('mail.invite');
    expect(page.textContent).toContain('This code has expired');
  });
});
