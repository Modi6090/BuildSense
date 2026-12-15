FROM node:24-bookworm-slim AS dependencies
WORKDIR /workspace
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
# Prisma is generated explicitly in the services stage.
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM dependencies AS services
COPY packages/database/prisma/schema.prisma packages/database/prisma/schema.prisma
RUN --mount=type=cache,target=/root/.cache/prisma \
    for attempt in 1 2 3; do \
      if pnpm run db:generate; then exit 0; fi; \
      if [ "$attempt" -lt 3 ]; then sleep "$((attempt * 5))"; fi; \
    done; exit 1
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY packages packages
# Keep migration history readable by the unprivileged Prisma CLI.
RUN chmod a+r packages/database/prisma/migrations/*/migration.sql
USER node

FROM dependencies AS dashboard
ARG DEVOPSAI_API_ORIGIN=http://api:4000
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/dashboard apps/dashboard
COPY packages/shared/src packages/shared/src
RUN pnpm run build
RUN chown -R node:node apps/dashboard/.next
USER node
CMD ["pnpm", "--filter", "@devopsai/dashboard", "run", "start", "--hostname", "0.0.0.0"]
