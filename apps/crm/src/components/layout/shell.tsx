'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { DemoExpiredLock, DemoExpiredContext } from './demo-expired-lock';
import { ShellChromeProvider, useShellChromeState } from './shell-title';
import { api, clearAuth, ensureValidSession, getToken, getUser, updateStoredUser } from '@/lib/api';
import { canAccessRoute } from '@/lib/roles';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { PLATFORM_DASHBOARD_URL } from '@/lib/platform';

function titleFromPath(pathname: string, t: (key: string, fallback?: string) => string) {
  if (pathname.startsWith('/orders/new')) return t('orders.pos.title', 'POS');
  if (/^\/orders\/[^/]+\/receipt/.test(pathname)) return t('orderDetail.receipt', 'Chek');
  if (/^\/orders\/[^/]+/.test(pathname)) return t('orderDetail.title', 'Buyurtma');
  if (/^\/branches\/[^/]+/.test(pathname)) return t('branches.title', 'Filiallar');
  if (/^\/customers\/[^/]+/.test(pathname)) return t('customers.title', 'Mijozlar');
  if (pathname.startsWith('/dashboard')) return t('dash.title', 'Boshqaruv');
  if (pathname.startsWith('/orders')) return t('orders.title', 'Buyurtmalar');
  if (pathname.startsWith('/branches')) return t('branches.title', 'Filiallar');
  if (pathname.startsWith('/services')) return t('services.title', 'Xizmatlar');
  if (pathname.startsWith('/customers')) return t('customers.title', 'Mijozlar');
  if (pathname.startsWith('/courier')) return t('courier.title', 'Kuryer');
  if (pathname.startsWith('/reports')) return t('reports.title', 'Hisobotlar');
  if (pathname.startsWith('/expenses')) return t('expenses.title', 'Xarajatlar');
  if (pathname.startsWith('/staff')) return t('staff.title', 'Xodimlar');
  if (pathname.startsWith('/settings')) return t('settings.title', 'Sozlamalar');
  if (pathname.startsWith('/help')) return t('help.title', 'Yordam');
  return 'CleanWay CRM';
}

function AppShellFrame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const { title: overrideTitle, flush } = useShellChromeState();
  const [ready, setReady] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [demoExpired, setDemoExpired] = useState(false);
  const [demoLockOpen, setDemoLockOpen] = useState(false);
  const sessionRole = useRef<string | null>(null);

  const title = useMemo(
    () => overrideTitle ?? titleFromPath(pathname, t),
    [overrideTitle, pathname, t],
  );

  const isReceipt = pathname.includes('/receipt');

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (demoExpired && pathname.startsWith('/orders/new')) {
      router.replace('/orders');
    }
  }, [demoExpired, pathname, router]);

  useEffect(() => {
    document.body.style.overflow = mobileNavOpen || demoLockOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileNavOpen, demoLockOpen]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!getToken()) {
        clearAuth();
        router.replace('/login');
        return;
      }

      const valid = await ensureValidSession();
      if (cancelled) return;

      if (!valid) {
        clearAuth();
        router.replace('/login');
        return;
      }

      const user = getUser<{ role?: string }>();

      if (user?.role === 'platform_admin') {
        clearAuth();
        window.location.href = PLATFORM_DASHBOARD_URL;
        return;
      }

      sessionRole.current = user?.role ?? null;

      try {
        const p = await api<{
          organization?: { plan?: string; demoEndsAt?: string | null; demoExpired?: boolean };
        }>('/settings/profile');
        if (cancelled) return;
        const org = p.organization;
        const expired =
          org?.demoExpired === true ||
          org?.plan === 'expired' ||
          (org?.plan === 'demo' &&
            !!org.demoEndsAt &&
            new Date(org.demoEndsAt).getTime() < Date.now());
        setDemoExpired(expired);
        setDemoLockOpen(expired);
        updateStoredUser({ demoExpired: expired });
      } catch {
        if (cancelled) return;
      }

      setReady(true);
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    const role = sessionRole.current ?? getUser<{ role?: string }>()?.role;
    if (!role) return;
    if (!canAccessRoute(role, pathname)) {
      if (pathname !== '/dashboard') {
        router.replace('/dashboard');
      } else {
        clearAuth();
        router.replace('/login');
      }
    }
  }, [ready, pathname, router]);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="space-y-3 w-64">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <p className="text-sm text-muted-foreground text-center">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  // Chek sahifasi — shell chrome siz (print uchun)
  if (isReceipt) {
    return <>{children}</>;
  }

  return (
    <DemoExpiredContext.Provider value={demoExpired}>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Topbar
            title={title}
            onMenuClick={() => setMobileNavOpen(true)}
            demoExpired={demoExpired}
          />
          {demoLockOpen && <DemoExpiredLock onClose={() => setDemoLockOpen(false)} />}
          <main
            className={cn(
              'flex-1 animate-fade-in',
              flush ? 'overflow-hidden' : 'overflow-y-auto scrollbar-thin',
            )}
          >
            <div
              className={cn(
                flush ? 'h-full' : 'mx-auto max-w-7xl px-4 sm:px-6 py-4 sm:py-6',
              )}
            >
              {children}
            </div>
          </main>
        </div>
      </div>
    </DemoExpiredContext.Provider>
  );
}

/** Layout uchun: sidebar bir marta mount bo'ladi, sahifalar orasida saqlanadi. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ShellChromeProvider>
      <AppShellFrame>{children}</AppShellFrame>
    </ShellChromeProvider>
  );
}
