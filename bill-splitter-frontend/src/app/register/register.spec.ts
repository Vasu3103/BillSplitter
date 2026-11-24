import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { RegisterComponent } from './register';
import { AuthService } from '../services/auth';
describe('Register', () => {
  const auth = { register: vi.fn() };
  beforeEach(() => {
    auth.register.mockReset();
    TestBed.configureTestingModule({ imports: [RegisterComponent], providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });
  it('rejects mismatched and oversized UTF-8 passwords', () => {
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    component.form.setValue({ name: 'Test', email: 'test@example.com', password: 'password1', confirmPassword: 'password2' });
    component.register();
    expect(auth.register).not.toHaveBeenCalled();
    const unicode = '😀'.repeat(20);
    component.form.patchValue({ password: unicode, confirmPassword: unicode });
    expect(component.form.controls.password.hasError('passwordBytes')).toBe(true);
  });
  it('redirects to login after registering without sending confirmation', () => {
    auth.register.mockReturnValue(of({ id: 1, name: 'Test', email: 'test@example.com' }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const component = TestBed.createComponent(RegisterComponent).componentInstance;
    component.form.setValue({ name: ' Test ', email: 'test@example.com', password: 'password1', confirmPassword: 'password1' });
    component.register();
    expect(auth.register).toHaveBeenCalledWith({ name: 'Test', email: 'test@example.com', password: 'password1' });
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { registered: '1' } });
  });
});
