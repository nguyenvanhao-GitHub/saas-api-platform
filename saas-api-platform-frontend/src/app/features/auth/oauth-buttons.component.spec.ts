import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { takeReturnUrl } from '../../core/guards/auth.guard';
import { AuthService } from '../../core/services/auth.service';
import { OAuthButtonsComponent } from './oauth-buttons.component';

describe('OAuthButtonsComponent', () => {
  function create(providers: Observable<string[]>, query = {}, fragment: string | null = null) {
    TestBed.configureTestingModule({
      imports: [OAuthButtonsComponent],
      providers: [
        { provide: AuthService, useValue: { oauthProviders: () => providers } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query), fragment } },
        },
      ],
    });
    const fixture = TestBed.createComponent(OAuthButtonsComponent);
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];
  }

  beforeEach(() => sessionStorage.clear());

  it('offers what the server is set up for, at the address of the API', () => {
    const links = create(of(['github', 'google']));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      expect.stringMatching(/\/api\/v1\/auth\/oauth\/github$/),
      expect.stringMatching(/\/api\/v1\/auth\/oauth\/google$/),
    ]);
  });

  it('shows nothing without providers or when the API does not answer', () => {
    expect(create(of([]))).toEqual([]);
    TestBed.resetTestingModule();
    expect(create(throwError(() => new Error('offline')))).toEqual([]);
  });

  it('keeps the page the visitor asked for, with an invitation from an email', () => {
    const [link] = create(of(['github']), { returnUrl: '/profile' }, 'invite=abc');
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    expect(takeReturnUrl()).toBe('/profile#invite=abc');
    expect(takeReturnUrl()).toBeNull();
  });
});
