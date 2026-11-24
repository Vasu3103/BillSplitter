import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';
export const authGuard: CanActivateFn = () =>
  inject(AuthService).getToken() ? true : inject(Router).createUrlTree(['/login']);
export const guestGuard: CanActivateFn = () =>
  inject(AuthService).getToken() ? inject(Router).createUrlTree(['/dashboard']) : true;
