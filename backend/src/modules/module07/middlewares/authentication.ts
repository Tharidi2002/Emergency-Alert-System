import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../auth/auth.token';
import { findActiveUserById } from '../auth/auth.repository';
import type {} from '../types/express';

export async function authenticate(request: Request, response: Response, next: NextFunction): Promise<void> {
  const authorization = request.header('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

  if (!token) {
    response.status(401).json({
      success: false,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'A valid bearer token is required.',
    });
    return;
  }

  try {
    /*
    const tokenUser = verifyAccessToken(token);
    const activeUser = await findActiveUserById(tokenUser.userId);
    Issue: The original outer catch below treated database lookup failures as invalid tokens.
    */
    let tokenUser;
    try {
      // Issue: The outer catch treated database failures as invalid JWT failures.
      // This inner catch isolates token verification and preserves a 401 for bad tokens.
      tokenUser = verifyAccessToken(token);
    } catch {
      response.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'The access token is invalid or expired.',
      });
      return;
    }
    const activeUser = await findActiveUserById(tokenUser.userId);

    if (!activeUser) {
      response.status(401).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        message: 'The account is inactive or no longer exists.',
      });
      return;
    }

    request.auth = {
      userId: activeUser.U_ID,
      username: activeUser.Username,
      role: activeUser.UserType,
      authorityTypeId: activeUser.AuthorityTypeID,
    };
    next();
  } catch {
    response.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'The access token is invalid or expired.',
    });
  }
}
