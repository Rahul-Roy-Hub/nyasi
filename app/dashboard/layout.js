import { cookies } from 'next/headers';
import { AppSidebar, TopBar } from '@/components/app-sidebar';
import { WithClerk } from '@/components/clerk';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { stuck } from '@/lib/mail.js';
import { requireUser } from '@/lib/session.js';

export default async function DashboardLayout({ children }) {
  const { app, db, org, user } = await requireUser();
  const [counts, mail] = await Promise.all([
    db.get(`select (select count(*) from nyasi.findings where org_id = o.id and status = 'open' and severity = 'high') as findings,
      (select count(*) from nyasi.requests where org_id = o.id and status = 'open') as requests,
      (select count(*) from nyasi.breaches where org_id = o.id and closed_at is null) as breaches from nyasi.orgs o where o.id = ?`, org.id),
    stuck(app, org.id),
  ]);
  return (
    <WithClerk><SidebarProvider defaultOpen={(await cookies()).get('sidebar_state')?.value !== 'false'}>
      <a href="#main" className="sr-only rounded-md bg-card p-3 shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">Skip to content</a>
      <AppSidebar company={org.name} person={user.email} counts={{ ...counts, mail }} />
      <SidebarInset id="main" tabIndex={-1} className="min-w-0 outline-none">
        <TopBar />
        <div className="mx-auto w-full max-w-5xl px-4 pt-7 pb-20 sm:px-8">{children}</div>
      </SidebarInset>
    </SidebarProvider></WithClerk>
  );
}
