import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../services/translation.service';
import { languageInterceptor } from './language.interceptor';

describe('languageInterceptor', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([languageInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  it('asks the API for messages in the language the console shows', async () => {
    await TestBed.inject(TranslationService).setLanguage('ko');
    TestBed.inject(HttpClient).get('/api/v1/products').subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/v1/products');
    expect(req.request.headers.get('Accept-Language')).toBe('ko');
  });
});
