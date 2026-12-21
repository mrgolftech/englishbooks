import { AppError } from './errors';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeAndValidateEmail(raw: unknown, required: boolean): string {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email) {
    if (required) {
      throw new AppError(400, 'EMAIL_REQUIRED', '请输入邮箱地址');
    }
    return '';
  }
  if (email.length > 120 || !EMAIL_RE.test(email)) {
    throw new AppError(400, 'INVALID_EMAIL', '邮箱格式不正确，请检查后重试');
  }
  return email;
}
