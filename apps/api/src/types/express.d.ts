import type { authService } from '../modules/auth/auth.service.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: Awaited<ReturnType<typeof authService.authenticate>>;
    }
  }
}
export {};
