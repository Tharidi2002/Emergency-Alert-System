import type { NextFunction, Request, Response } from 'express';

export interface ProfileUpdateRequest {
  firstName?: string;
  middleName?: string | null;
  lastName?: string;
}

export function validateProfileUpdate(req: Request, res: Response, next: NextFunction): void {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ success: false, message: 'Invalid profile update body.' });
    return;
  }

  const allowedFields = new Set(['firstName', 'middleName', 'lastName']);
  const submittedFields = Object.keys(body);
  if (submittedFields.length === 0 || submittedFields.some((field) => !allowedFields.has(field))) {
    res.status(400).json({
      success: false,
      message: 'Provide at least one valid profile field to update.',
    });
    return;
  }

  const errors: string[] = [];
  const update: ProfileUpdateRequest = {};

  if ('firstName' in body) {
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    if (!firstName || firstName.length > 50) {
      errors.push('First name is required and must not exceed 50 characters.');
    } else {
      update.firstName = firstName;
    }
  }

  if ('middleName' in body) {
    if (body.middleName !== null && typeof body.middleName !== 'string') {
      errors.push('Middle name must be a string or null.');
    } else {
      const middleName = typeof body.middleName === 'string' ? body.middleName.trim() : null;
      if (middleName && middleName.length > 50) {
        errors.push('Middle name must not exceed 50 characters.');
      } else {
        update.middleName = middleName;
      }
    }
  }

  if ('lastName' in body) {
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    if (!lastName || lastName.length > 50) {
      errors.push('Last name is required and must not exceed 50 characters.');
    } else {
      update.lastName = lastName;
    }
  }

  if (errors.length > 0) {
    res.status(400).json({ success: false, message: 'Validation failed.', errors });
    return;
  }

  req.body = update;
  next();
}
