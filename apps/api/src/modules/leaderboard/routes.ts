import { Prisma } from '../../config/prisma-client.js';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { getPagination, paginationMeta } from '../../lib/pagination.js';
import { parse } from '../../lib/zod.js';

const querySchema = z.object({ period: z.enum(['daily', 'weekly', 'monthly', 'allTime']).default('allTime') });

function periodStart(period: 'daily' | 'weekly' | 'monthly') {
  const now = new Date();
  const start = new Date(now);
  if (period === 'monthly') start.setUTCMonth(now.getUTCMonth());
  if (period === 'weekly') start.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  start.setUTCHours(0, 0, 0, 0);
  return start;
}

export const leaderboardRouter = Router();
leaderboardRouter.get('/', async (request, response) => {
  const { period } = parse(querySchema, request.query);
  const { page, limit, skip } = getPagination(request);
  if (period === 'allTime') {
    const [users, totals] = await prisma.$transaction([
      prisma.$queryRaw<Array<{ id: string; username: string; displayName: string; avatarUrl: string | null; points: number; level: number }>>(Prisma.sql`
        SELECT id, username, "displayName", "avatarUrl", points, level
        FROM "User"
        WHERE "deletedAt" IS NULL
          AND status = 'ACTIVE'
          AND points > 0
          AND username NOT ILIKE 'smoke%'
          AND username NOT ILIKE 'debug%'
          AND username NOT ILIKE 'dbg%'
          AND username NOT ILIKE 'test%'
          AND LOWER(BTRIM(username)) NOT IN ('dbg', 'debug', 'quiz debug', 'fegih_yoxlama2')
          AND LOWER(BTRIM(COALESCE("displayName", ''))) <> 'quiz debug'
        ORDER BY points DESC, "createdAt" ASC
        LIMIT ${limit} OFFSET ${skip}
      `),
      prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
        SELECT COUNT(*) AS count
        FROM "User"
        WHERE "deletedAt" IS NULL
          AND status = 'ACTIVE'
          AND points > 0
          AND username NOT ILIKE 'smoke%'
          AND username NOT ILIKE 'debug%'
          AND username NOT ILIKE 'dbg%'
          AND username NOT ILIKE 'test%'
          AND LOWER(BTRIM(username)) NOT IN ('dbg', 'debug', 'quiz debug', 'fegih_yoxlama2')
          AND LOWER(BTRIM(COALESCE("displayName", ''))) <> 'quiz debug'
      `),
    ]);
    const total = Number(totals[0]?.count ?? 0);
    response.json({ data: users.map((user, index) => ({ ...user, profileImage: user.avatarUrl, rank: skip + index + 1 })), meta: paginationMeta(page, limit, total) });
    return;
  }

  const from = periodStart(period);
  const eligibleUsers = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT id
    FROM "User"
    WHERE "deletedAt" IS NULL
      AND status = 'ACTIVE'
      AND username NOT ILIKE 'smoke%'
          AND username NOT ILIKE 'debug%'
          AND username NOT ILIKE 'dbg%'
          AND username NOT ILIKE 'test%'
          AND LOWER(BTRIM(username)) NOT IN ('dbg', 'debug', 'quiz debug', 'fegih_yoxlama2')
          AND LOWER(BTRIM(COALESCE("displayName", ''))) <> 'quiz debug'
  `);
  const grouped = await prisma.pointLedgerEntry.groupBy({ by: ['userId'], where: { amount: { gt: 0 }, createdAt: { gte: from }, userId: { in: eligibleUsers.map((user) => user.id) } }, _sum: { amount: true }, orderBy: { _sum: { amount: 'desc' } }, skip, take: limit });
  const counts = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
    SELECT COUNT(DISTINCT p."userId") AS count
    FROM "PointLedgerEntry" p
    INNER JOIN "User" u ON u.id = p."userId"
    WHERE p."amount" > 0
      AND p."createdAt" >= ${from}
      AND u."deletedAt" IS NULL
      AND u.status = 'ACTIVE'
      AND u."username" NOT ILIKE 'smoke%'
      AND u."username" NOT ILIKE 'debug%'
      AND u."username" NOT ILIKE 'dbg%'
      AND u."username" NOT ILIKE 'test%'
      AND LOWER(BTRIM(u."username")) NOT IN ('dbg', 'debug', 'quiz debug', 'fegih_yoxlama2')
      AND LOWER(BTRIM(COALESCE(u."displayName", ''))) <> 'quiz debug'
  `);
  const users = await prisma.user.findMany({ where: { id: { in: grouped.map((row) => row.userId) } }, select: { id: true, username: true, displayName: true, avatarUrl: true, level: true } });
  const byId = new Map(users.map((user) => [user.id, user]));
  const data = grouped.flatMap((row, index) => {
    const user = byId.get(row.userId);
    return user ? [{ ...user, profileImage: user.avatarUrl, points: row._sum.amount, rank: skip + index + 1 }] : [];
  });
  response.json({ data, meta: paginationMeta(page, limit, Number(counts[0]?.count ?? 0)) });
});

