# Development environment

Linux Mint is the project development environment. Use Node.js 24, the root-pinned pnpm release, Python 3.12, Docker Engine and Compose. Read the [root README](../../README.md#develop-on-the-host) for the full startup sequence and [environment configuration](ENVIRONMENT-CONFIGURATION.md) for local file ownership.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm db:generate
pnpm typecheck
pnpm test
```

Build the dashboard with its dev server stopped. Use a separate terminal for each app process and start PostgreSQL/Redis with the Docker host override if those services run outside the process environment. Launch the host API with an explicitly loaded root environment file if OAuth is enabled.

From `apps/ai-engine`:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests
```

Use [Docker setup](DOCKER-GUIDE.md) for a container-first environment.
