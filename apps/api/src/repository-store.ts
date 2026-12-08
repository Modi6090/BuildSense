import { Prisma } from "@devopsai/database";
import type { PrismaClient } from "@devopsai/database";

const repositoryFields = {
  id: true, githubAccountId: true, githubRepositoryId: true, owner: true, name: true,
  isPrivate: true, visibility: true, defaultBranch: true, url: true,
} satisfies Prisma.RepositorySelect;

type Connection = {
  organizationId: string;
  githubAccountId: string;
  githubRepositoryId: bigint;
  owner: string;
  name: string;
  isPrivate: boolean;
  visibility: string;
  defaultBranch: string;
  url: string;
};

export function createRepositoryStore(db: PrismaClient) {
  return {
    async findAccounts(organizationId: string, accountId?: string) {
      return db.gitHubAccount.findMany({
        where: { organizationId, ...(accountId && { id: accountId }) },
        orderBy: { id: "asc" },
        take: 2,
        select: { id: true, githubUserId: true, encryptedAccessToken: true, tokenExpiresAt: true },
      });
    },

    async connect(connection: Connection) {
      try {
        return await db.repository.create({ data: connection, select: repositoryFields });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      }
      const { organizationId, githubRepositoryId, ...metadata } = connection;
      const [reconnected] = await db.repository.updateManyAndReturn({
        where: { organizationId, githubRepositoryId, disconnectedAt: { not: null } },
        data: { ...metadata, disconnectedAt: null },
        select: repositoryFields,
      });
      return reconnected;
    },

    async disconnect(organizationId: string, id: string) {
      const now = new Date();
      // Preserve the original disconnect timestamp on a repeated DELETE.
      const updated = await db.repository.updateMany({
        where: { organizationId, id, disconnectedAt: null }, data: { disconnectedAt: now },
      });
      if (updated.count > 0) return true;
      return Boolean(await db.repository.findUnique({
        where: { organizationId_id: { organizationId, id } }, select: { id: true },
      }));
    },
  };
}

export type RepositoryStore = ReturnType<typeof createRepositoryStore>;
