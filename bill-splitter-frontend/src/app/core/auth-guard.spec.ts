import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { authGuard, guestGuard } from './auth-guard';
import { AuthService } from '../services/auth';
describe('authentication guards', () => {
  const auth = { getToken: vi.fn() };
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] }));
  it('redirects unauthenticated users and admits authenticated users', () => {
    auth.getToken.mockReturnValue(null);
    const denied = TestBed.runInInjectionContext(() => authGuard({} as never, {} as never));
    expect(TestBed.inject(Router).serializeUrl(denied as never)).toBe('/login');
    auth.getToken.mockReturnValue('token');
    expect(TestBed.runInInjectionContext(() => authGuard({} as never, {} as never))).toBe(true);
    const guest = TestBed.runInInjectionContext(() => guestGuard({} as never, {} as never));
    expect(TestBed.inject(Router).serializeUrl(guest as never)).toBe('/dashboard');
  });
});
