'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  /** 'icon' for headers (plain sun/moon button), 'switch' for settings rows. */
  variant?: 'switch' | 'icon';
}

export function ThemeToggle({ variant = 'switch' }: ThemeToggleProps) {
  // resolvedTheme is the theme actually shown; `theme` is 'system' until the user picks one
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return variant === 'icon'
      ? <div className="w-5 h-5" aria-hidden="true" />
      : <div className="w-12 h-6 rounded-full bg-brand-text/5" />;
  }

  const isDark = resolvedTheme === 'dark';
  const toggle = () => setTheme(isDark ? 'light' : 'dark');
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  if (variant === 'icon') {
    // Shows the theme you'd switch to: a sun in dark mode, a moon in light mode
    return (
      <button
        type="button"
        onClick={toggle}
        className="flex flex-shrink-0 items-center text-brand-text hover:text-brand-accent transition-colors rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50"
        aria-label={label}
        title={label}
      >
        {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      onClick={toggle}
      className={`relative flex flex-shrink-0 items-center w-12 h-6 rounded-full transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50 ${isDark ? 'bg-brand-panel border border-brand-text/10' : 'bg-black/10'}`}
      aria-label="Dark mode"
      title={label}
    >
      <div
        className={`absolute w-5 h-5 rounded-full flex items-center justify-center transition-transform duration-300 transform ${isDark ? 'translate-x-6 bg-brand-text' : 'translate-x-1 bg-white'}`}
      >
        {isDark
          ? <Moon size={10} className="text-brand-panel fill-brand-panel" />
          : <Sun size={10} className="text-amber-500 fill-amber-500" />
        }
      </div>
    </button>
  );
}
