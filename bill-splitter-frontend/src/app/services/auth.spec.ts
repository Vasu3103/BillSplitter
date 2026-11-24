import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth';
import { API_URL } from '../core/api';
const token = (expires: number) => 'header.' + btoa(JSON.stringify({ exp: expires })) + '.signature';
describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const router = { navigate: vi.fn() };
  beforeEach(() => {
    localStorage.clear(); router.navigate.mockClear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Router, useValue: router }] });
    auth = TestBed.inject(AuthService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); auth.logout(); localStorage.clear(); });
  it('stores a successful login and restores it after reload', () => {
    const value = token(Math.floor(Date.now() / 1000) + 3600);
    auth.login({ email: 'test@example.com', password: 'password' }).subscribe();
    http.expectOne(API_URL + '/auth/login').flush({ token: value, expiresAt: Date.now() + 3600000 });
    expect(auth.getToken()).toBe(value);
    const restored = new AuthService(TestBed.inject(HttpClient), router as unknown as Router);
    expect(restored.getToken()).toBe(value);
    restored.logout();
  });
  it('clears malformed and expired tokens', () => {
    for (const value of ['not-a-jwt', token(1), 'h.' + btoa('{}') + '.s']) {
      localStorage.setItem('token', value);
      expect(auth.getToken()).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
    }
  });
  it('loads structured profile data', () => {
    localStorage.setItem('token', token(Math.floor(Date.now() / 1000) + 3600));
    const profile = { id: 1, name: 'Test', email: 'test@example.com' };
    auth.getProfile().subscribe();
    http.expectOne(API_URL + '/user/profile').flush(profile);
    expect(auth.profile()).toEqual(profile);
  });
  it('ignores profile responses from a logged-out session', () => {
    localStorage.setItem('token', token(Math.floor(Date.now() / 1000) + 3600));
    auth.getProfile().subscribe();
    auth.logout();
    http.expectOne(API_URL + '/user/profile').flush({ id: 1, name: 'Test', email: 'test@example.com' });
    expect(auth.profile()).toBeNull();
  });
  it('clears profile and token on logout', () => {
    localStorage.setItem('token', token(Math.floor(Date.now() / 1000) + 3600));
    auth.profile.set({ id: 1, name: 'Test', email: 'test@example.com' });
    auth.logout();
    expect(auth.profile()).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: {} });
  });
  it('logs out when the expiry timer fires', () => {
    vi.useFakeTimers();
    const value = token(Math.floor(Date.now() / 1000) + 2);
    auth.login({ email: 'test@example.com', password: 'password' }).subscribe();
    http.expectOne(API_URL + '/auth/login').flush({ token: value });
    vi.advanceTimersByTime(2100);
    expect(auth.getToken()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: '1' } });
    vi.useRealTimers();
  });
});
