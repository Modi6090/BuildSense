# Frontend architecture

Next.js App Router renders a single landing page with React and Tailwind CSS. The [root layout](../../apps/dashboard/app/layout.tsx) owns shared markup and metadata. The [landing page](../../apps/dashboard/app/page.tsx) introduces the product. The [global stylesheet](../../apps/dashboard/app/globals.css) loads Tailwind layers.

Repository management and OAuth are API capabilities. The dashboard has no connected repository view, authorization flow, or incident data integration. The historical [decision notes](../DECISIONS.md) defer Shadcn UI and Recharts to data-backed screens. To build or run the scaffold, use the [development guide](../07-infrastructure-and-deployment/DEVELOPMENT-ENVIRONMENT.md).
