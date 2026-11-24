import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../services/auth';
import { errorMessage } from '../core/form-errors';
function passwordsMatch(control: AbstractControl): ValidationErrors | null {
  return control.get('password')?.value === control.get('confirmPassword')?.value ? null : { mismatch: true };
}
function passwordBytes(control: AbstractControl): ValidationErrors | null {
  return new TextEncoder().encode(control.value || '').length > 72 ? { passwordBytes: true } : null;
}
@Component({ selector: 'app-register', standalone: true, imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.html', styleUrl: './register.css' })
export class RegisterComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72), passwordBytes]],
    confirmPassword: ['', Validators.required]
  }, { validators: passwordsMatch });
  readonly loading = signal(false);
  readonly error = signal('');
  register(): void {
    if (this.loading()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set('');
    const { name, email, password } = this.form.getRawValue();
    this.auth.register({ name: name.trim(), email: email.trim(), password }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: () => void this.router.navigate(['/login'], { queryParams: { registered: '1' } }),
      error: error => this.error.set(errorMessage(error))
    });
  }
}
