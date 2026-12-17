import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/AppHeader";
import { LegalLinks } from "@/components/LegalLinks";
import { GameRightsNotice } from "@/components/GameRightsNotice";
import { getCurrentUser, getIsAdmin } from "@/lib/data";

export async function AppShell({ children, navigationPrefetch = true, wideContent = false, activeHref }: {
  children: ReactNode;
  navigationPrefetch?: boolean;
  wideContent?: boolean;
  activeHref?: string;
}) {
  const [user, isAdmin] = await Promise.all([getCurrentUser(), getIsAdmin()]);

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-surface">
      <AppHeader activeHref={activeHref} showAdmin={isAdmin} showEnvironment={user.is_anonymous === false} navigationPrefetch={navigationPrefetch} />
      <main className={wideContent ? "mx-auto max-w-[1800px] px-3 py-4 sm:px-4 sm:py-6" : "mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-6"}>{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-3 py-4 sm:px-4">
          <div className="flex justify-end"><LegalLinks /></div>
          <GameRightsNotice />
        </div>
      </footer>
    </div>
  );
}
