export const API_URL = 'http://localhost:8080/api';
export interface Profile { id: number; name: string; email: string; }
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest extends LoginRequest { name: string; }
export interface LoginResponse { token: string; expiresAt: number; }
