import type { LoginInput, RegisterInput } from './types';

/** The same limits the backend enforces (docs/api-orders), checked on the device first so mistakes show at once. */
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function validateRegister(input: RegisterInput): FieldErrors<RegisterInput> {
  const errors: FieldErrors<RegisterInput> = {}, name = input.displayName?.trim() ?? '';
  if (!/^[A-Za-z0-9_]{3,20}$/.test(input.username)) errors.username = 'Tên đăng nhập dài 3–20 ký tự, chỉ gồm chữ không dấu, số và gạch dưới.';
  if (input.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) errors.email = 'Email chưa đúng dạng, ví dụ ten@example.com.';
  if (input.password.length < 6 || input.password.length > 64) errors.password = 'Mật khẩu dài 6–64 ký tự.';
  if (name.length > 24) errors.displayName = 'Tên hiển thị tối đa 24 ký tự.';
  return errors;
}

export function validateLogin(input: LoginInput): FieldErrors<LoginInput> {
  const errors: FieldErrors<LoginInput> = {};
  if (input.login.trim().length < 3) errors.login = 'Nhập tên đăng nhập hoặc email.';
  if (input.password.length < 6) errors.password = 'Mật khẩu dài ít nhất 6 ký tự.';
  return errors;
}
