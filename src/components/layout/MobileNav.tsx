import { Menu, User } from 'lucide-react';
import { useState } from 'react';
import type { RouteId } from '../../config/navigation.ts';
import { getEffectiveRole, PROFILE_LABEL_BY_ROLE } from '../../config/routeAccess.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { useFirebase } from '../auth/FirebaseProvider.tsx';
import { MobixWordmark } from '../brand/MobixWordmark.tsx';
import { Drawer } from '../ui/Drawer.tsx';
import { ThemeToggle } from '../ui/ThemeToggle.tsx';
import { SidebarNav, type NavCounts } from './Sidebar.tsx';

interface MobileNavProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  counts?: NavCounts;
}

/**
 * Sticky frosted-glass mobile header bar with instant Light / Dark switcher.
 */
export function MobileNav({ activeRoute, onNavigate, counts }: MobileNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isDark } = useTheme();
  const { user, userRole, isAdmin } = useFirebase();
  const effectiveRole = getEffectiveRole(Boolean(user), userRole, isAdmin);
  const profileLabel = PROFILE_LABEL_BY_ROLE[effectiveRole];

  const handleSelect = (route: RouteId) => {
    onNavigate(route);
    setMenuOpen(false);
  };

  return (
    <>
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/62 dark:bg-[#0B1A24]/56 backdrop-blur-xl text-[#0C1E28] dark:text-[#F4F8FB] border-b border-[#0C1E28]/10 dark:border-white/14 px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={menuOpen}
          className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl text-[#0C1E28] dark:text-[#F4F8FB] hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => handleSelect('home')}
          aria-label="Go to Mobix home"
          className="inline-flex items-center min-h-11 px-2 rounded-xl cursor-pointer shrink-0"
        >
          <MobixWordmark tone={isDark ? 'dark' : 'light'} size="sm" />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggle variant="icon" />
          <button
            type="button"
            onClick={() => handleSelect('account')}
            aria-label={profileLabel}
            title={profileLabel}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl bg-white/60 dark:bg-white/10 border border-[#0C1E28]/12 dark:border-white/16 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#C97D00] dark:hover:border-[#F5B700] cursor-pointer shrink-0"
          >
            <User className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Mobix navigation"
        side="left"
        tone={isDark ? 'dark' : 'light'}
      >
        <div className="-m-5 h-full">
          <SidebarNav
            activeRoute={activeRoute}
            onNavigate={handleSelect}
            variant="drawer"
            counts={counts}
          />
        </div>
      </Drawer>
    </>
  );
}
