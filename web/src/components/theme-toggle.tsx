'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

type ThemeChoice = 'light' | 'dark';

function readStored(): ThemeChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const t = localStorage.getItem('theme');
    if (t === 'dark' || t === 'light') return t;
  } catch {
    /* ignore */
  }
  return null;
}

function apply(theme: ThemeChoice) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem('theme', theme);
  } catch {
    /* ignore */
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeChoice>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = readStored();
    const initial =
      stored ??
      (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    apply(initial);
    queueMicrotask(() => {
      setTheme(initial);
      setMounted(true);
    });
  }, []);

  function toggle() {
    const next: ThemeChoice = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    apply(next);
  }

  if (!mounted) {
    return (
      <Button type="button" variant="ghost" size="sm" className="w-[72px]" aria-hidden>
        …
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      title={theme === 'dark' ? '切换为浅色' : '切换为深色'}
      onClick={toggle}
    >
      {theme === 'dark' ? '浅色' : '深色'}
    </Button>
  );
}
