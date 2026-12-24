import { HttpErrorResponse } from '@angular/common/http';
import { problemCode, problemText } from './problem';

describe('problemText', () => {
  const refused = (error: unknown) => new HttpErrorResponse({ status: 400, error });

  it('names every field that is not valid', () => {
    const errors = ['targetUrl must be a URL address', 'events: unknown event'];
    expect(problemText(refused({ detail: 'The data is not valid', errors }))).toBe(
      errors.join('\n'),
    );
  });

  it('gives the reason of the API, or nothing when there is none to read', () => {
    expect(problemText(refused({ detail: 'Unpaid invoice', errors: [] }))).toBe('Unpaid invoice');
    for (const body of [null, 'Bad Gateway', {}, new Blob(['{}']), new ProgressEvent('error')])
      expect(problemText(refused(body))).toBe('');
    expect(problemText(undefined)).toBe('');
  });

  it('reads the code', () => {
    expect(problemCode(refused({ code: 'MFA_REQUIRED' }))).toBe('MFA_REQUIRED');
    expect(problemCode(refused(null))).toBeUndefined();
  });
});
