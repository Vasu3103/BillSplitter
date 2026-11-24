import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from './auth-interceptor';
import { AuthService } from '../services/auth';
import { API_URL } from '../core/api';
describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  const auth = { getToken: vi.fn(() => 'current-token'), logout: vi.fn() };
  beforeEach(() => {
    auth.getToken.mockReset().mockReturnValue('current-token'); auth.logout.mockClear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(), { provide: AuthService, useValue: auth }] });
    client = TestBed.inject(HttpClient); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('attaches bearer credentials only to protected backend requests', () => {
    client.get(API_URL + '/user/profile').subscribe();
    const request = http.expectOne(API_URL + '/user/profile');
    expect(request.request.headers.get('Authorization')).toBe('Bearer current-token');
    request.flush({});
    for (const url of ['https://example.com/api/data', API_URL + '.evil/data', API_URL + '/auth/login', API_URL + '/auth/register']) {
      client.get(url).subscribe();
      const publicRequest = http.expectOne(url);
      expect(publicRequest.request.headers.has('Authorization')).toBe(false);
      publicRequest.flush({});
    }
  });
  it('clears the rejected session on a protected 401', () => {
    client.get(API_URL + '/user/profile').subscribe({ error: () => {} });
    http.expectOne(API_URL + '/user/profile').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).toHaveBeenCalledWith(true);
  });
  it('does not log out for an incorrect password or a server error', () => {
    for (const [url, status] of [[API_URL + '/auth/login', 401], [API_URL + '/user/profile', 500]] as const) {
      client.get(url).subscribe({ error: () => {} });
      http.expectOne(url).flush({}, { status, statusText: 'Error' });
    }
    expect(auth.logout).not.toHaveBeenCalled();
  });
  it('does not clear a new session when an old request fails', () => {
    client.get(API_URL + '/user/profile').subscribe({ error: () => {} });
    auth.getToken.mockReturnValue('new-token');
    http.expectOne(API_URL + '/user/profile').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
  it('does not clear a login completed after a request without credentials', () => {
    auth.getToken.mockReturnValue(null as unknown as string);
    client.get(API_URL + '/user/profile').subscribe({ error: () => {} });
    auth.getToken.mockReturnValue('new-token');
    http.expectOne(API_URL + '/user/profile').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
