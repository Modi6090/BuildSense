"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { AnalyticsDashboard } from "./analytics-dashboard";
import { WebhookControls } from "./webhook-controls";
import { OrganizationSwitcher, SignInButton, UserButton, useAuth } from "@clerk/nextjs";

export function AccountControls({ dashboardOrigin, children, initialSearch }: { dashboardOrigin?: string; children?: ReactNode; initialSearch?: string }) {
  useEffect(() => {
    if (!dashboardOrigin || location.origin === dashboardOrigin) return;
    const target = new URL(dashboardOrigin);
    const loopback = ["localhost", "127.0.0.1"];
    if (target.protocol === "http:" && location.protocol === "http:" && target.port === location.port &&
        loopback.includes(target.hostname) && loopback.includes(location.hostname)) {
      location.replace(target.origin + "/");
    }
  }, [dashboardOrigin]);
  const { isLoaded, isSignedIn, orgId, orgRole } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) {
    return <SignInButton mode="modal"><button className="rounded bg-slate-900 px-4 py-2 text-white">Sign in</button></SignInButton>;
  }
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-4">
        <OrganizationSwitcher hidePersonal />
        <UserButton />
        {orgRole === "org:admin" && (
          <a className="rounded bg-slate-900 px-4 py-2 text-white" href="/api/github/connect">
            Connect GitHub
          </a>
        )}
      </div>
      {children && (!orgId || orgRole !== "org:admin") && <p role="alert">Select an organization where you are an administrator.</p>}
      {orgId && orgRole === "org:admin" && (
        <div key={orgId} className="space-y-8">
          {children ?? <><AnalyticsDashboard initialSearch={initialSearch} /><WebhookControls /></>}
        </div>
      )}
    </div>
  );
}
