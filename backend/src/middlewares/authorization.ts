import type { NextFunction, Request, Response } from 'express';
import { hasRolePermission } from '../modules/auth/permission.repository';
import type { PermissionCode } from '../modules/auth/permissions';

export function authorizePermission(permissionCode: PermissionCode) {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    if (!request.auth) {
      response.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Authentication is required before checking permissions.',
      });
      return;
    }

    try {
      const allowed = await hasRolePermission(request.auth.role, permissionCode);

      if (!allowed) {
        response.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'Your role does not have permission to access this endpoint.',
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function authorizeCivilian() {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (!request.auth || request.auth.role !== 'Civilian') {
      response.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Only civilian accounts can perform this operation.',
      });
      return;
    }

    next();
  };
}
