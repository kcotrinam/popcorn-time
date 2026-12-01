import type { RequestHandler } from 'express';
import { getAuthenticatedUser } from '../../middlewares/require-authentication.js';
import {
  createRecommendationSchema,
  recommendationParamsSchema,
  recommendationQuerySchema,
} from './recommendations.schemas.js';
import { recommendationsService } from './recommendations.service.js';
export const recommendationsController: {
  create: RequestHandler;
  list: RequestHandler;
  accept: RequestHandler;
  reject: RequestHandler;
} = {
  create: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    res
      .status(201)
      .json(
        await recommendationsService.create(user.id, createRecommendationSchema.parse(req.body)),
      );
  }) satisfies RequestHandler,
  list: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json(
      await recommendationsService.list(user.id, recommendationQuerySchema.parse(req.query)),
    );
  }) satisfies RequestHandler,
  accept: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json(
      await recommendationsService.accept(user.id, recommendationParamsSchema.parse(req.params).id),
    );
  }) satisfies RequestHandler,
  reject: (async (req, res) => {
    const user = getAuthenticatedUser(req);
    await recommendationsService.reject(user.id, recommendationParamsSchema.parse(req.params).id);
    res.status(204).send();
  }) satisfies RequestHandler,
};
