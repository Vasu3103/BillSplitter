import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_URL } from '../core/api';
import { AuthService } from '../services/auth';
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API_URL + '/')) return next(request);
  if (request.url === API_URL + '/auth/login' || request.url === API_URL + '/auth/register') return next(request);
  const auth = inject(AuthService);
  const token = auth.getToken();
  const authenticated = token ? request.clone({ setHeaders: { Authorization: 'Bearer ' + token } }) : request;
  return next(authenticated).pipe(catchError((error: HttpErrorResponse) => {
    // An old request must not clear a newer login.
    const currentToken = auth.getToken();
    if (error.status === 401 && (!currentToken || currentToken === token)) auth.logout(true);
    return throwError(() => error);
  }));
};
