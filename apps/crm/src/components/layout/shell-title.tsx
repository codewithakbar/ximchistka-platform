'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type ShellChrome = {
  title: string | null;
  flush: boolean;
  setTitle: (title: string | null) => void;
  setFlush: (flush: boolean) => void;
};

const ShellChromeContext = createContext<ShellChrome | null>(null);

export function ShellChromeProvider({ children }: { children: ReactNode }) {
  const [title, setTitleState] = useState<string | null>(null);
  const [flush, setFlushState] = useState(false);

  const setTitle = useCallback((next: string | null) => setTitleState(next), []);
  const setFlush = useCallback((next: boolean) => setFlushState(next), []);

  const value = useMemo(
    () => ({ title, flush, setTitle, setFlush }),
    [title, flush, setTitle, setFlush],
  );

  return (
    <ShellChromeContext.Provider value={value}>{children}</ShellChromeContext.Provider>
  );
}

function useShellChrome() {
  const ctx = useContext(ShellChromeContext);
  if (!ctx) {
    throw new Error('useShellChrome AppShell ichida ishlatilishi kerak');
  }
  return ctx;
}

/** Sahifa topbar sarlavhasini o'rnatadi (layout shell saqlanib qoladi). */
export function useShellTitle(title: string) {
  const { setTitle } = useShellChrome();
  useEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
}

/** POS kabi to'liq ekran rejim. */
export function useShellFlush(flush = true) {
  const { setFlush } = useShellChrome();
  useEffect(() => {
    setFlush(flush);
    return () => setFlush(false);
  }, [flush, setFlush]);
}

export function useShellChromeState() {
  return useShellChrome();
}
