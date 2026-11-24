import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_URL, LoginRequest, LoginResponse, Profile, RegisterRequest } from '../core/api';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenKey = 'token';
  private expiryTimer?: ReturnType<typeof setTimeout>;
  readonly profile = signal<Profile | null>(null);
  constructor(private http: HttpClient, private router: Router) {
    this.scheduleExpiry();
    window.addEventListener('storage', (event) => {
      if (event.key === this.tokenKey || event.key === null) {
        this.profile.set(null);
        if (!this.getToken()) this.logout();
        else this.scheduleExpiry();
      }
    });
  }
  register(request: RegisterRequest): Observable<Profile> {
    return this.http.post<Profile>(API_URL + '/auth/register', request, { timeout: 15000 });
  }
  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(API_URL + '/auth/login', request, { timeout: 15000 }).pipe(tap(response => {
      localStorage.setItem(this.tokenKey, response.token);
      this.profile.set(null);
      this.scheduleExpiry();
    }));
  }
  getProfile(): Observable<Profile> {
    const requestedToken = this.getToken();
    return this.http.get<Profile>(API_URL + '/user/profile', { timeout: 15000 }).pipe(tap(profile => {
      if (requestedToken && requestedToken === this.getToken()) this.profile.set(profile);
    }));
  }
  private expiration(token: string): number {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return 0;
      const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
      return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp * 1000 : 0;
    } catch { return 0; }
  }
  getToken(): string | null {
    const token = localStorage.getItem(this.tokenKey);
    if (!token || this.expiration(token) <= Date.now()) {
      localStorage.removeItem(this.tokenKey);
      this.profile.set(null);
      return null;
    }
    return token;
  }
  logout(expired = false): void {
    clearTimeout(this.expiryTimer);
    localStorage.removeItem(this.tokenKey);
    this.profile.set(null);
    void this.router.navigate(['/login'], { queryParams: expired ? { expired: '1' } : {} });
  }
  private scheduleExpiry(): void {
    clearTimeout(this.expiryTimer);
    const token = this.getToken();
    if (token) this.expiryTimer = setTimeout(() => this.logout(true),
      Math.min(this.expiration(token) - Date.now(), 2147483647));
  }
}
