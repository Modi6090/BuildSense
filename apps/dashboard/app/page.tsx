import { ClerkProvider } from "@clerk/nextjs";
import { connection } from "next/server";
import { AccountControls } from "./account-controls";

export default async function DashboardPage() {
  await connection();
  // Clerk and the GitHub callback both require the configured browser origin.
  const callback = process.env.GITHUB_OAUTH_CALLBACK_URL;
  const dashboardOrigin = callback ? new URL(callback).origin : undefined;
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 text-slate-900 sm:px-6 lg:py-12">
      <h1 className="text-4xl font-semibold tracking-tight">DevOpsAI</h1>
      <p className="mt-3 text-slate-600">GitHub Actions failure investigation</p>
      {publishableKey && (
        <div className="mt-8">
          <ClerkProvider publishableKey={publishableKey}>
            <AccountControls dashboardOrigin={dashboardOrigin} />
          </ClerkProvider>
        </div>
      )}
    </main>
  );
}
