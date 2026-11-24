import { HttpErrorResponse } from '@angular/common/http';
export function errorMessage(error: HttpErrorResponse): string {
  if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
  const fields = error.error?.fieldErrors as Record<string, string> | undefined;
  if (fields && Object.keys(fields).length) return Object.entries(fields).map(([field, message]) => field + ': ' + message).join('. ');
  return typeof error.error?.message === 'string' ? error.error.message : 'Something went wrong. Please try again.';
}
