'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Currency, UserProfile } from './types';

const TOKEN_KEY = 'fintrack_token';
const USER_KEY = 'fintrack_user';
const PRIVACY_KEY = 'fintrack_hide_balances';
const THEME_KEY = 'fintrack_theme';

export function useSession() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const savedToken = window.localStorage.getItem(TOKEN_KEY);
    const savedUser = window.localStorage.getItem(USER_KEY);
    setToken(savedToken);
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser) as UserProfile);
      } catch {
        setUser(null);
      }
    }
    setHydrated(true);
  }, []);

  const saveSession = useCallback((nextToken: string, nextUser?: UserProfile) => {
    window.localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    if (nextUser) {
      window.localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  return { token, user, hydrated, saveSession, clearSession };
}

export function usePrivacyMode() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(window.localStorage.getItem(PRIVACY_KEY) === '1');
  }, []);

  const toggle = useCallback(() => {
    setHidden((prev) => {
      const next = !prev;
      window.localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
      return next;
    });
  }, []);

  return { hidden, toggle };
}

export function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_KEY);
    const initial =
      saved === 'light' || saved === 'dark'
        ? saved
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem(THEME_KEY, next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}

export function formatMoney(
  amount: number | string,
  currency: Currency,
  hidden = false,
): string {
  if (hidden) return currency === 'USD' ? '$••••' : 'ZWG ••••';
  const num = Number(amount);
  const formatted = Number.isFinite(num)
    ? num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0.00';
  return currency === 'USD' ? `$${formatted}` : `ZWG ${formatted}`;
}