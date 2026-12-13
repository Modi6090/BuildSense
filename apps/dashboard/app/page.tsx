import { ClerkProvider } from "@clerk/nextjs";
import { connection } from "next/server";
import { AccountControls } from "./account-controls";

export default async function DashboardPage() {
  await connection();
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">DevOpsAI</h1>
      <p className="mt-3 text-slate-600">GitHub Actions failure investigation</p>
      {publishableKey && (
        <header className="mt-10">
          <ClerkProvider publishableKey={publishableKey}>
            <AccountControls />
          </ClerkProvider>
        </header>
      )}
    </main>
  );
}
