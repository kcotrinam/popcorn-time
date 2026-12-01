import type { Prisma, User } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export const authRepository = {
  findUserByEmail: (emailNormalized: string) =>
    prisma.user.findUnique({ where: { emailNormalized } }),
  findUserById: (id: string) => prisma.user.findFirst({ where: { id, deletedAt: null } }),
  createUser: (data: Prisma.UserCreateInput) => prisma.user.create({ data }),
  verifyUser: (id: string) =>
    prisma.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } }),
  updateLastLogin: (id: string) =>
    prisma.user.update({ where: { id }, data: { lastLoginAt: new Date() } }),
  createVerificationToken: (userId: string, tokenHash: string, expiresAt: Date) =>
    prisma.emailVerificationToken.create({ data: { userId, tokenHash, expiresAt } }),
  async consumeVerificationToken(tokenHash: string, now: Date) {
    return prisma.$transaction(async (tx) => {
      const record = await tx.emailVerificationToken.findUnique({ where: { tokenHash } });
      if (!record || record.usedAt || record.expiresAt <= now) return false;

      const consumed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!consumed.count) return false;

      await tx.user.updateMany({
        where: { id: record.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      return true;
    });
  },
  createResetToken: (userId: string, tokenHash: string, expiresAt: Date) =>
    prisma.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } }),
  async isResetTokenUsable(tokenHash: string, now: Date) {
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { usedAt: true, expiresAt: true },
    });
    return Boolean(record && !record.usedAt && record.expiresAt > now);
  },
  async completePasswordReset(tokenHash: string, passwordHash: string, now: Date) {
    return prisma.$transaction(async (tx) => {
      const record = await tx.passwordResetToken.findUnique({ where: { tokenHash } });
      if (!record || record.usedAt || record.expiresAt <= now) return false;

      const consumed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!consumed.count) return false;

      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  },
  createSession: (data: Prisma.RefreshSessionUncheckedCreateInput) =>
    prisma.refreshSession.create({ data }),
  async rotateSession(
    tokenHash: string,
    replacement: Omit<Prisma.RefreshSessionUncheckedCreateInput, 'userId' | 'familyId'>,
    now: Date,
  ) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.refreshSession.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      if (!current || current.expiresAt <= now) return { status: 'invalid' as const };

      if (current.revokedAt || current.replacedById) {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { status: 'reused' as const };
      }

      const next = await tx.refreshSession.create({
        data: {
          ...replacement,
          userId: current.userId,
          familyId: current.familyId,
        },
      });
      const replaced = await tx.refreshSession.updateMany({
        where: {
          id: current.id,
          revokedAt: null,
          replacedById: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now, replacedById: next.id },
      });

      if (!replaced.count) {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { status: 'reused' as const };
      }

      return { status: 'rotated' as const, user: current.user };
    });
  },
  findSession: (tokenHash: string) =>
    prisma.refreshSession.findUnique({ where: { tokenHash }, include: { user: true } }),
  revokeSession: (id: string) =>
    prisma.refreshSession.update({ where: { id }, data: { revokedAt: new Date() } }),
};
export type AuthUser = User;
