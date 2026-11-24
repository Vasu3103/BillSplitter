import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, throwError } from 'rxjs';
import { LoginComponent } from './login';
import { AuthService } from '../services/auth';
describe('Login', () => {
  const auth = { login: vi.fn() };
  beforeEach(() => {
    auth.login.mockReset();
    TestBed.configureTestingModule({ imports: [LoginComponent], providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });
  it('does not submit invalid fields', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.login();
    expect(auth.login).not.toHaveBeenCalled();
  });
  it('shows credential errors and allows retry', () => {
    auth.login.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401, error: { message: 'Invalid email or password' } })));
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.form.setValue({ email: 'test@example.com', password: 'password' });
    component.login();
    expect(component.error()).toBe('Invalid email or password');
    expect(component.loading()).toBe(false);
  });
  it('prevents duplicate requests and navigates on success', () => {
    const response = new Subject();
    auth.login.mockReturnValue(response);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.form.setValue({ email: 'test@example.com', password: 'password' });
    component.login(); component.login();
    expect(auth.login).toHaveBeenCalledTimes(1);
    response.next({ token: 'token' }); response.complete();
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
    expect(component.loading()).toBe(false);
  });
});
