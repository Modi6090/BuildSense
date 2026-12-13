"use client";

import { WebhookControls } from "./webhook-controls";
import { OrganizationSwitcher, SignInButton, UserButton, useAuth } from "@clerk/nextjs";

export function AccountControls() {
  const { isLoaded, isSignedIn, orgId, orgRole } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) {
    return <SignInButton mode="modal"><button className="rounded bg-slate-900 px-4 py-2 text-white">Sign in</button></SignInButton>;
  }
  return (
    <div className="flex flex-wrap items-center gap-4">
      <OrganizationSwitcher hidePersonal />
      <UserButton />
      {orgRole === "org:admin" && (
        <a className="rounded bg-slate-900 px-4 py-2 text-white" href="/api/github/connect">
          Connect GitHub
        </a>
      )}
      {orgRole === "org:admin" && <WebhookControls key={orgId} />}
    </div>
  );
}
