FROM node:24-bookworm-slim AS dependencies
WORKDIR /workspace
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

FROM dependencies AS services
COPY apps/api apps/api
COPY apps/worker apps/worker
COPY packages packages
USER node

FROM dependencies AS dashboard
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/dashboard apps/dashboard
RUN npm run build
RUN chown -R node:node apps/dashboard/.next
USER node
CMD ["npm", "run", "start", "-w", "@devopsai/dashboard", "--", "--hostname", "0.0.0.0"]
