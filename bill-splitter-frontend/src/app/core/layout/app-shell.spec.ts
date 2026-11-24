import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { AppShell } from './app-shell';
import { AuthService } from '../../services/auth';
import { routes } from '../../app.routes';
import { GroupsApi } from '../../features/groups/groups-api';
import { ExpensesApi } from '../../features/expenses/expenses-api';
import { BalancesApi } from '../../features/expenses/balances-api';
import { SettlementsApi } from '../../features/settlements/settlements-api';

describe('Workspace navigation', () => {
  const profile = { id: 1, name: 'Test', email: 'test@example.com' };
  const auth = { profile: signal(profile), getProfile: vi.fn(), getToken: vi.fn(), logout: vi.fn() };

  beforeEach(() => {
    auth.profile.set(profile);
    auth.getProfile.mockReset().mockReturnValue(of(profile));
    auth.getToken.mockReset().mockReturnValue('token');
    auth.logout.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: AuthService, useValue: auth },
        { provide: GroupsApi, useValue: { list: () => of([]), invitations: () => of([]) } },
        { provide: ExpensesApi, useValue: {} }, { provide: SettlementsApi, useValue: {} }, { provide: BalancesApi, useValue: { dashboard: () => of({ currencies: [], groups: [] }) } }]
    });
  });

  it('keeps the shell and profile while navigating all workspace pages', async () => {
    const harness = await RouterTestingHarness.create('/dashboard');
    expect(harness.routeNativeElement?.textContent).toContain('Welcome, Test');
    for (const [path, heading] of [['/groups', 'Groups'], ['/expenses', 'Expenses'], ['/activity', 'Activity'], ['/account', 'Account']]) {
      await harness.navigateByUrl(path);
      expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe(heading);
      expect(harness.routeNativeElement?.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe(path);
    }
    expect(harness.routeNativeElement?.textContent).toContain(profile.email);
    expect(auth.getProfile).toHaveBeenCalledTimes(1);
    (harness.routeNativeElement?.querySelector('header button') as HTMLButtonElement).click();
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  it('protects direct entry to every workspace route', async () => {
    auth.getToken.mockReturnValue(null);
    const harness = await RouterTestingHarness.create();
    for (const path of ['/dashboard', '/groups', '/groups/1', '/groups/1/expenses/new', '/groups/1/balances', '/groups/1/repayments', '/settlements/1', '/expenses', '/expenses/1', '/activity', '/account']) {
      await harness.navigateByUrl(path);
      expect(TestBed.inject(Router).url).toBe('/login');
      expect(harness.routeNativeElement?.querySelector('.shell')).toBeNull();
    }
    expect(auth.getProfile).not.toHaveBeenCalled();
  });

  it('checks the session again when navigating within the shell', async () => {
    const harness = await RouterTestingHarness.create('/dashboard');
    auth.getToken.mockReturnValue(null);
    await harness.navigateByUrl('/account');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('shows loading and a retryable error before rendering the workspace', () => {
    const response = new Subject<typeof profile>();
    auth.getProfile.mockReturnValue(response);
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain('Loading');
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeNull();
    response.error(new HttpErrorResponse({ status: 0 }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Cannot reach');
    auth.getProfile.mockReturnValue(of(profile));
    fixture.nativeElement.querySelector('app-state-panel button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
