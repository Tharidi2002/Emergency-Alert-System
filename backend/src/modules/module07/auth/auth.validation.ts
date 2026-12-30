import type { Request, Response, NextFunction } from 'express';

export interface CivilianRegistrationRequest {
  firstName: string;
  middleName: string | null;
  lastName: string;
  username: string;
  password: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface PasswordResetRequest {
  currentPassword: string;
  newPassword: string;
}

export function validateCivilianRegistration(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const body = req.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({
      success: false,
      message: 'Invalid request body.',
    });
    return;
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';

  const middleName = typeof body.middleName === 'string' ? body.middleName.trim() || null : null;

  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';

  const username = typeof body.username === 'string' ? body.username.trim() : '';

  const password = typeof body.password === 'string' ? body.password : '';

  const errors: string[] = [];

  if (!firstName || firstName.length > 50) {
    errors.push('First name is required and must not exceed 50 characters.');
  }

  if (middleName && middleName.length > 50) {
    errors.push('Middle name must not exceed 50 characters.');
  }

  if (!lastName || lastName.length > 50) {
    errors.push('Last name is required and must not exceed 50 characters.');
  }

  if (username.length < 3 || username.length > 100) {
    errors.push('Username must contain between 3 and 100 characters.');
  } else if (!/^[A-Za-z0-9._-]+$/.test(username)) {
    errors.push('Username can only contain letters, numbers, periods, underscores, and hyphens.');
  }

  if (password.length < 8) {
    errors.push('Password must contain at least 8 characters.');
  } else if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.push('Password must not exceed 72 UTF-8 bytes.');
  }

  if (errors.length > 0) {
    res.status(400).json({
      success: false,
      message: 'Validation failed.',
      errors,
    });
    return;
  }

  req.body = {
    firstName,
    middleName,
    lastName,
    username,
    password,
  } satisfies CivilianRegistrationRequest;

  next();
}

export function validateLogin(req: Request, res: Response, next: NextFunction): void {
  const body = req.body;
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!username || !password) {
    res.status(400).json({
      success: false,
      message: 'Username and password are required.',
    });
    return;
  }

  req.body = { username, password } satisfies LoginRequest;
  next();
}

export function validatePasswordReset(req: Request, res: Response, next: NextFunction): void {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    res.status(400).json({
      success: false,
      message: 'Current password is required and the new password must contain 8 to 72 bytes.',
    });
    return;
  }

  req.body = { currentPassword, newPassword } satisfies PasswordResetRequest;
  next();
}
