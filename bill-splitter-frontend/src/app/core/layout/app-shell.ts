import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth';
import { errorMessage } from '../form-errors';
import { StatePanel } from '../../shared/state-panel';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, StatePanel],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css'
})
export class AppShell implements OnInit {
  readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly navigation = [
    { path: '/dashboard', label: 'Dashboard', symbol: 'D' },
    { path: '/groups', label: 'Groups', symbol: 'G' },
    { path: '/expenses', label: 'Expenses', symbol: 'E' },
    { path: '/activity', label: 'Activity', symbol: 'H' },
    { path: '/account', label: 'Account', symbol: 'A' }
  ];

  ngOnInit(): void { this.loadProfile(); }

  loadProfile(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.auth.getProfile().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false))
    ).subscribe({ error: error => this.error.set(errorMessage(error)) });
  }
}
