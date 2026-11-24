import { Component, inject } from '@angular/core';
import { AuthService } from '../../services/auth';

@Component({ selector: 'app-account-page', template: `
  <p class="eyebrow">YOUR PROFILE</p><h1>Account</h1>
  <p class="page-intro">The details associated with your BillSplitter account.</p>
  @if (auth.profile(); as profile) {
    <section class="account-card" aria-label="Profile details">
      <dl><dt>Name</dt><dd>{{ profile.name }}</dd><dt>Email</dt><dd>{{ profile.email }}</dd></dl>
      <p class="muted">When your session expires, you will be asked to log in again.</p>
      <button class="secondary" type="button" (click)="auth.logout()">Log out</button>
    </section>
  }
`, styles: `
  .account-card { max-width: 640px; padding: 28px; border: 1px solid #dbe5e4; border-radius: 16px; background: white; }
  dl { margin: 0; } dt { font-size: .85rem; color: #526b67; margin-bottom: 8px; }
  dd { margin: 0 0 24px; font-weight: 600; overflow-wrap: anywhere; }
  button { width: auto; }
` })
export class AccountPage { readonly auth = inject(AuthService); }
