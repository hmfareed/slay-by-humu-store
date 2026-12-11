'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, 
  ShoppingBag, 
  ShoppingCart, 
  Users, 
  Settings, 
  LogOut, 
  Menu,
  X,
  MessageSquare,
  Star,
  TriangleAlert,
  ExternalLink,
  Store
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import AdminSearchBar from '@/components/admin/AdminSearchBar';
import AdminNotificationsBell from '@/components/admin/AdminNotificationsBell';

const emptySubscribe = () => () => {};

const sidebarLinks = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'Products', href: '/admin/products', icon: ShoppingBag },
  { name: 'Orders', href: '/admin/orders', icon: ShoppingCart },
  { name: 'Customers', href: '/admin/customers', icon: Users },
  { name: 'Reviews', href: '/admin/reviews', icon: Star },
  { name: 'Messages', href: '/admin/messages', icon: MessageSquare },
  { name: 'Errors', href: '/admin/errors', icon: TriangleAlert },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const { user, isLoading, logout } = useAuth();

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsProfileOpen(false);
  }

  useEffect(() => {
    if (!isProfileOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px)');

    const syncViewport = (mobile: boolean) => {
      setIsMobile(mobile);
      setIsSidebarOpen(!mobile);
    };

    syncViewport(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      syncViewport(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // The admin pages are hidden from non-admins here; every admin API route
  // also checks the role on the server. Wait for hydration before reading the
  // browser-cached session so SSR HTML and the first client render match.
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isAdmin = isHydrated && !isLoading && user?.role === 'admin';

  useEffect(() => {
    if (isLoading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'admin') router.replace('/'); // Not authorized
  }, [isLoading, user, router]);

  const handleLogout = () => {
    setIsProfileOpen(false);
    logout();
  };

  const adminInitials = (user?.name || 'SH')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'SH';

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#0C0C0C] flex flex-col items-center justify-center text-zinc-300 gap-3">
        <span className="w-6 h-6 border-2 border-[#C5A059]/30 border-t-[#C5A059] rounded-full animate-spin"></span>
        <span className="text-xs uppercase tracking-[0.2em] font-medium text-zinc-400">Verifying Admin Access...</span>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-[#FBFBFA] dark:bg-[#0C0C0C] flex overflow-hidden">
      
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobile && isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside
        aria-hidden={!isSidebarOpen}
        inert={!isSidebarOpen}
        className={`fixed inset-y-0 left-0 flex flex-col w-72 h-screen z-50
          bg-white dark:bg-[#121212] border-r border-zinc-200/80 dark:border-zinc-800/80 shadow-xl md:shadow-none
          transition-transform duration-200 ease-in-out
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`}
      >
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800/60 flex items-center justify-between">
          <Link href="/admin" className="group flex flex-col">
            <span className="font-serif text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white group-hover:text-[#C5A059] transition-colors">
              Slay <span className="font-sans font-light text-zinc-400 dark:text-zinc-500">by</span> Humu
            </span>
            <span className="text-[10px] uppercase tracking-[0.25em] font-medium text-[#C5A059] -mt-0.5">
              Atelier Admin
            </span>
          </Link>
          {isMobile && (
            <button 
              onClick={() => setIsSidebarOpen(false)} 
              className="md:hidden text-zinc-500 hover:text-black dark:hover:text-white active:scale-95 transition-all p-1"
            >
              <X size={20} />
            </button>
          )}
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {sidebarLinks.map((link) => {
            const isActive = pathname === link.href || (link.href !== '/admin' && pathname.startsWith(link.href));
            const Icon = link.icon;
            
            return (
              <Link key={link.name} href={link.href} onClick={() => isMobile && setIsSidebarOpen(false)}>
                <div className={`flex items-center px-4 py-3 rounded-xl transition-all duration-150 group relative
                  ${isActive 
                    ? 'bg-zinc-900 text-white dark:bg-zinc-800/90 shadow-sm font-semibold' 
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 bg-[#C5A059] rounded-r-full" />
                  )}
                  <Icon size={18} className={`mr-3 transition-colors ${isActive ? 'text-[#C5A059]' : 'text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200'}`} />
                  <span className="text-sm">{link.name}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800/60 space-y-1">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => isMobile && setIsSidebarOpen(false)}
            className="flex items-center justify-between w-full px-4 py-2.5 rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-white active:scale-[0.98] transition-all duration-150"
          >
            <span className="flex items-center">
              <Store size={17} className="mr-3 text-[#C5A059]" />
              <span className="font-medium text-sm">View Live Store</span>
            </span>
            <ExternalLink size={13} className="text-zinc-400" />
          </Link>
          <button 
            onClick={handleLogout}
            className="flex items-center w-full px-4 py-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 active:scale-[0.98] transition-all duration-150"
          >
            <LogOut size={18} className="mr-3" />
            <span className="font-medium text-sm">Logout / Exit</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 flex flex-col h-screen overflow-hidden relative
          transition-[margin-left] duration-200 ease-in-out
          ${isSidebarOpen ? 'md:ml-72' : 'md:ml-0'}`}
      >
        
        {/* Top Navbar */}
        <header className="h-20 w-full shrink-0 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between px-6 z-30 sticky top-0">
          <div className="flex items-center">
            <button 
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
              aria-expanded={isSidebarOpen}
              className="mr-4 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 active:scale-95 transition-all"
            >
              <Menu size={22} />
            </button>
            
            {/* Search Bar */}
            <AdminSearchBar />
          </div>

          <div className="flex items-center space-x-3">
            <AdminNotificationsBell />

            {/* Admin Profile Menu */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsProfileOpen((prev) => !prev)}
                aria-label="Admin account menu"
                aria-expanded={isProfileOpen}
                aria-haspopup="menu"
                className="h-10 w-10 rounded-full ring-2 ring-[#C5A059]/30 hover:ring-[#C5A059]/70 p-[2px] bg-zinc-100 dark:bg-zinc-900 active:scale-95 transition-all cursor-pointer"
              >
                <div className="w-full h-full bg-zinc-900 dark:bg-zinc-800 rounded-full overflow-hidden flex items-center justify-center text-zinc-100 shadow-sm">
                  {user?.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar}
                      alt={user.name || 'Admin'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-serif font-bold tracking-wider text-[#C5A059]">
                      {adminInitials}
                    </span>
                  )}
                </div>
              </button>

              {isProfileOpen && (
                <div
                  role="menu"
                  aria-label="Admin account options"
                  className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {user?.name || 'Administrator'}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {user?.email}
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <Link
                      href="/admin/settings"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white transition-colors"
                    >
                      <Settings size={15} className="text-[#C5A059]" />
                      Store &amp; Account Settings
                    </Link>
                    <Link
                      href="/"
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Store size={15} className="text-[#C5A059]" />
                        View Live Storefront
                      </span>
                      <ExternalLink size={12} className="text-zinc-400" />
                    </Link>
                    <div className="my-1 border-t border-zinc-100 dark:border-zinc-800/80" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                    >
                      <LogOut size={15} />
                      Log Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 w-full overflow-y-auto p-6 md:p-10 scroll-smooth">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-full"
          >
            {children}
          </motion.div>
        </div>
        
      </main>
    </div>
  );
}
