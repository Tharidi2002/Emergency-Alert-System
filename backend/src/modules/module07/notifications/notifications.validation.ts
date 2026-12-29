import type { NextFunction, Request, Response } from 'express';

export type NotificationPlatform = 'Android' | 'iOS' | 'Web';

export interface DeviceTokenRequest {
  token: string;
  platform: NotificationPlatform;
}

export function validateDeviceToken(req: Request, res: Response, next: NextFunction): void {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const platform = req.body?.platform;
  if (!token || !['Android', 'iOS', 'Web'].includes(platform)) {
    res.status(400).json({ success: false, message: 'A valid device token and platform are required.' });
    return;
  }
  req.body = { token, platform } satisfies DeviceTokenRequest;
  next();
}
