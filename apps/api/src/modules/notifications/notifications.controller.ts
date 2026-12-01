import type { RequestHandler } from 'express';
import { getAuthenticatedUser } from '../../middlewares/require-authentication.js';
import { notificationParamsSchema, notificationQuerySchema } from './notifications.schemas.js';
import { notificationsService } from './notifications.service.js';
const userId = (req: Parameters<RequestHandler>[0]) => getAuthenticatedUser(req).id;
export const notificationsController = {
  list: (async (req, res) =>
    res.json(
      await notificationsService.list(userId(req), notificationQuerySchema.parse(req.query)),
    )) as RequestHandler,
  unreadCount: (async (req, res) =>
    res.json(await notificationsService.unreadCount(userId(req)))) as RequestHandler,
  markRead: (async (req, res) => {
    await notificationsService.markRead(userId(req), notificationParamsSchema.parse(req.params).id);
    res.status(204).send();
  }) as RequestHandler,
  markAllRead: (async (req, res) => {
    await notificationsService.markAllRead(userId(req));
    res.status(204).send();
  }) as RequestHandler,
  deleteOne: (async (req, res) => {
    await notificationsService.deleteOne(
      userId(req),
      notificationParamsSchema.parse(req.params).id,
    );
    res.status(204).send();
  }) as RequestHandler,
  clearRead: (async (req, res) => {
    await notificationsService.clearRead(userId(req));
    res.status(204).send();
  }) as RequestHandler,
};
