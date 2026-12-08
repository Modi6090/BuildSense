import { Prisma } from "@devopsai/database";
import type { PrismaClient } from "@devopsai/database";

export function createGitHubOAuthStore(db: PrismaClient) {
  return {
    async start(state: {
      stateDigest: string;
      browserDigest: string;
      organizationId: string;
      expiresAt: Date;
    }, now: Date) {
      await db.gitHubOAuthState.deleteMany({ where: { expiresAt: { lte: now } } });
      try {
        await db.gitHubOAuthState.create({ data: state });
        return true;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
          return false;
        }
        throw error;
      }
    },

    async consume(stateDigest: string, browserDigest: string, now: Date) {
      try {
        // DELETE returns the tenant only to the request that consumes the state.
        const { organizationId } = await db.gitHubOAuthState.delete({
          where: { stateDigest, browserDigest, expiresAt: { gt: now } },
          select: { organizationId: true },
        });
        return organizationId;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
          return undefined;
        }
        throw error;
      }
    },

    async saveAccount(account: {
      organizationId: string;
      githubUserId: bigint;
      login: string;
      encryptedAccessToken: string;
      tokenType: string;
      tokenScope: string | null;
      tokenExpiresAt: Date | null;
    }) {
      const { organizationId, githubUserId, ...data } = account;
      const { id } = await db.gitHubAccount.upsert({
        where: { organizationId_githubUserId: { organizationId, githubUserId } },
        create: account,
        update: data,
        select: { id: true },
      });
      return id;
    },
  };
}

export type GitHubOAuthStore = ReturnType<typeof createGitHubOAuthStore>;
