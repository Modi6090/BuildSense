# BUG-025 — Production dependency advisories

**2026-12-18.** A registry-backed `pnpm audit --prod --json` reported five high and six moderate advisories. Next.js 15.5.28 had a patched 15.5.29 release; Next pinned old PostCSS and BullMQ resolved semver 7.8.5. Updated the direct Next pin and scoped the existing PostCSS and semver dependency resolutions to 8.5.34 and 7.8.6. The lockfile change is confined to those dependencies and associated Next platform packages.

Re-audit returned three high, zero moderate and zero critical. Remaining findings are in Prisma configuration tooling and are documented with applicability and upstream references in [QA security review](../../phases/PHASE_8_QA_REPORT.md#10-security-findings-and-fixes). No incompatible Prisma major upgrade or forced deepmerge major override.

Verification: see the final regression and build matrix in [Phase 8 QA](../../phases/PHASE_8_QA_REPORT.md).
