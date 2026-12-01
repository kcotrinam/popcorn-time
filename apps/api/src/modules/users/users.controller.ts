import type { RequestHandler } from 'express';
import { getAuthenticatedUser } from '../../middlewares/require-authentication.js';
import { lookupUsernameSchema, setupUsernameSchema } from './users.schemas.js';
import { usersService } from './users.service.js';
export const usersController: { setupUsername: RequestHandler; lookup: RequestHandler } = {
  setupUsername: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json(
      await usersService.setupUsername(user.id, setupUsernameSchema.parse(req.body).username),
    );
  }) satisfies RequestHandler,
  lookup: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json(await usersService.lookup(user.id, lookupUsernameSchema.parse(req.query).username));
  }) satisfies RequestHandler,
};
