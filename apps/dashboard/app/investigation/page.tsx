import { ClerkProvider } from "@clerk/nextjs";
import { connection } from "next/server";
import { AccountControls } from "../account-controls";
import { FailureInvestigation } from "../failure-investigation";

export const metadata = { referrer: "no-referrer" as const };

export default async function InvestigationPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const query = new URLSearchParams();
  const back = new URLSearchParams();
  for (const key of ["from", "to", "repositoryId", "category", "kind", "signature"]) {
    const value = params[key];
    if (typeof value === "string") query.set(key, value);
  }
  for (const key of ["from", "to", "returnRepositoryId", "compare"]) {
    const value = params[key];
    if (typeof value === "string" && value) back.set(key === "returnRepositoryId" ? "repositoryId" : key, value);
  }
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return <main className="mx-auto max-w-7xl px-4 py-8 text-slate-900 sm:px-6 lg:py-12">
    <h1 className="mb-6 text-4xl font-semibold tracking-tight">DevOpsAI</h1>
    {publishableKey ? <ClerkProvider publishableKey={publishableKey}>
      <AccountControls>
        <FailureInvestigation search={query.toString()} back={"/?" + back} />
      </AccountControls>
    </ClerkProvider> : <p>Sign-in is unavailable.</p>}
  </main>;
}
