'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2Icon, ClipboardCheckIcon, DatabaseIcon, GlobeIcon, InboxIcon, LayoutDashboardIcon, LogOutIcon, SettingsIcon, ShieldAlertIcon, SquareCheckIcon } from 'lucide-react';
import { isHere } from '@/components/client';
import { Logo, SOURCE } from '@/components/kit';
import { LogOut } from '@/components/log-out';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';

const D = '/dashboard';
const GROUPS = [
  [null, [{ href: D, text: 'Overview', icon: LayoutDashboardIcon, exact: true }]],
  ['Set up', [
    { href: `${D}/website`, text: 'Website check', icon: GlobeIcon },
    { href: `${D}/map`, text: 'Data map', icon: DatabaseIcon, count: 'findings' },
    { href: `${D}/vendors`, text: 'Vendors', icon: Building2Icon },
    { href: `${D}/consent`, text: 'Consent', icon: SquareCheckIcon },
  ]],
  ['Respond', [
    { href: `${D}/requests`, text: 'Requests', icon: InboxIcon, count: 'requests' },
    { href: `${D}/breaches`, text: 'Breaches', icon: ShieldAlertIcon, count: 'breaches' },
  ]],
  ['Show', [{ href: `${D}/report`, text: 'Readiness report', icon: ClipboardCheckIcon }]],
];
const SETTINGS = { href: `${D}/settings`, text: 'Settings', icon: SettingsIcon, count: 'mail' };
const ALL = [...GROUPS.flatMap(([, items]) => items), SETTINGS];

// Names for the pages below each section. Pages with an ID in the address use `*`.
const BELOW = {
  [`${D}/consent/languages`]: 'Languages', [`${D}/consent/languages/*`]: 'Translate', [`${D}/consent/install`]: 'Install', [`${D}/consent/log`]: 'Consent log', [`${D}/consent/purpose/*`]: 'Purpose',
  [`${D}/requests/*`]: 'Request', [`${D}/breaches/*`]: 'Breach', [`${D}/settings/keys`]: 'Keys', [`${D}/settings/outbox`]: 'Outbox', [`${D}/settings/activity`]: 'Activity', [`${D}/settings/login`]: 'Login', [`${D}/settings/login/*`]: 'Login',
};

function Item({ item, counts }) {
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  const here = isHere(path, item);
  const count = counts[item.count];
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={here} className="h-9 gap-2.5 px-2.5 data-active:shadow-xs [&_svg]:text-muted-foreground data-active:[&_svg]:text-primary" render={<Link href={item.href} aria-current={here ? 'page' : undefined} onClick={() => setOpenMobile(false)} />}>
        <item.icon aria-hidden="true" /><span>{item.text}</span>
      </SidebarMenuButton>
      {count > 0 && <SidebarMenuBadge className="top-2! right-2 bg-destructive/10 text-destructive! peer-data-active/menu-button:text-destructive">{count}</SidebarMenuBadge>}
    </SidebarMenuItem>
  );
}

export function AppSidebar({ company, person, counts }) {
  return (
    <Sidebar variant="inset">
      <SidebarHeader className="flex-row items-center gap-2.5 px-3 py-3">
        <Logo className="size-8" />
        <div className="grid min-w-0"><span className="font-heading leading-tight font-semibold">Nyasi</span><span className="truncate text-xs text-muted-foreground" title={company}>{company}</span></div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main">
          {GROUPS.map(([label, items]) => (
            <SidebarGroup key={label || 'top'} className="py-1.5">
              {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
              <SidebarGroupContent><SidebarMenu className="gap-0.5">{items.map((item) => <Item key={item.href} item={item} counts={counts} />)}</SidebarMenu></SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="gap-0.5">
          <Item item={SETTINGS} counts={counts} />
          <SidebarMenuItem><LogOut render={SidebarMenuButton} className="h-9 gap-2.5 px-2.5 [&_svg]:text-muted-foreground"><LogOutIcon aria-hidden="true" /><span>Log out</span></LogOut></SidebarMenuItem>
        </SidebarMenu>
        <p className="truncate px-2.5 text-xs text-muted-foreground" title={person}>{person}</p>
        <p className="px-2.5 pb-1 text-xs text-muted-foreground"><a className="link" href={SOURCE} target="_blank" rel="noreferrer">Source code</a></p>
      </SidebarFooter>
    </Sidebar>
  );
}

export function TopBar() {
  const path = usePathname();
  const top = ALL.find((item) => item.href !== D && isHere(path, item));
  const below = BELOW[path] || BELOW[path.replace(/\/[^/]+$/, '/*')];
  return (
    <div className="flex h-13 shrink-0 items-center gap-2 border-b px-4 print:hidden">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-4 self-center!" />
      <Breadcrumb>
        <BreadcrumbList>
          {below && <><BreadcrumbItem><BreadcrumbLink render={<Link href={top.href} />}>{top.text}</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /></>}
          <BreadcrumbItem><BreadcrumbPage>{below || top?.text || 'Overview'}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
