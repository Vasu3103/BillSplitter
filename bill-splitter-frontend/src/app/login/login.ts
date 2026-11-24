import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../services/auth';
import { errorMessage } from '../core/form-errors';
@Component({ selector: 'app-login', standalone: true, imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html', styleUrl: './login.css' })
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(72)]]
  });
  readonly loading = signal(false);
  readonly error = signal('');
  get notice(): string {
    if (this.route.snapshot.queryParamMap.has('expired')) return 'Your session ended. Please log in again.';
    if (this.route.snapshot.queryParamMap.has('registered')) return 'Account created. You can now log in.';
    return '';
  }
  login(): void {
    if (this.loading()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.error.set('');
    this.loading.set(true);
    const request = this.form.getRawValue();
    this.auth.login({ ...request, email: request.email.trim() }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: () => void this.router.navigate(['/dashboard']),
      error: error => this.error.set(errorMessage(error))
    });
  }
}
