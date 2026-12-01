import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { authService } from '../modules/auth/auth.service.js';

export const requireAuthentication: RequestHandler = async (req, _res, next) => {
  try {
    req.auth = await authService.authenticate(req.cookies?.pt_access as string | undefined);
    next();
  } catch (error) {
    next(error);
  }
};

export function getAuthenticatedUser(req: Request) {
  if (!req.auth) throw new AppError(401, ErrorCode.UNAUTHORIZED, 'Authentication required');
  return req.auth;
}
