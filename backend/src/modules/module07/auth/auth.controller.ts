import type { Request, Response, NextFunction } from 'express';
import { registerCivilian as registerCivilianService, resetPassword as resetPasswordService } from './auth.service';
import type { CivilianRegistrationRequest, LoginRequest, PasswordResetRequest } from './auth.validation';
import { login as loginService } from './auth.service';
import { AuthenticationError, RegistrationError } from './auth.errors';
import { recordAuditEvent } from '../audit/audit.service';
import { auditEventFromRequest } from '../audit/audit.types';

export async function registerCivilian(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = req.body as CivilianRegistrationRequest;

    await registerCivilianService(data);

    await recordAuditEvent(
      auditEventFromRequest(req, {
        actorUsername: data.username,
        actorRole: 'Civilian',
        actionCode: 'auth.register',
        targetType: 'user',
        targetId: data.username,
        description: 'Civilian account registered.',
        metadata: { userType: 'Civilian' },
      }),
    );

    res.status(201).json({
      success: true,
      message: 'Civilian account created successfully.',
      data: {
        username: data.username,
        userType: 'Civilian',
      },
    });
  } catch (error) {
    if (error instanceof RegistrationError) {
      res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }

    next(error);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }

    await resetPasswordService(userId, req.body as PasswordResetRequest);
    await recordAuditEvent(
      auditEventFromRequest(req, {
        actionCode: 'auth.password.reset',
        targetType: 'user',
        targetId: String(userId),
        description: 'User password reset.',
      }),
    );
    res.status(200).json({ success: true, message: 'Password reset successfully.' });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await loginService(req.body as LoginRequest);
    await recordAuditEvent(
      auditEventFromRequest(req, {
        actorUserId: result.user.userId,
        actorUsername: result.user.username,
        actorRole: result.user.role,
        actionCode: 'auth.login',
        targetType: 'user',
        targetId: String(result.user.userId),
        description: 'User logged in successfully.',
        metadata: { authorityTypeId: result.user.authorityTypeId },
      }),
    );
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }

    next(error);
  }
}
