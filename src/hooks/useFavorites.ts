import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = 'mc:favorites:v2';
const FAVORITES_EVENT = 'mc:favorites:updated';

function readFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeFavorites(ids: string[]): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: ids }));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavorites());

  useEffect(() => {
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<string[]>).detail;
      if (Array.isArray(detail)) setFavoriteIds(detail);
      else setFavoriteIds(readFavorites());
    };
    window.addEventListener(FAVORITES_EVENT, onUpdate);
    window.addEventListener('storage', onUpdate);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, onUpdate);
      window.removeEventListener('storage', onUpdate);
    };
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    const current = readFavorites();
    const exists = current.includes(id);
    const next = exists ? current.filter((x) => x !== id) : [id, ...current].slice(0, 100);
    writeFavorites(next);
    setFavoriteIds(next);
    return !exists;
  }, []);

  const isFavorite = useCallback(
    (id: string) => favoriteIds.includes(id),
    [favoriteIds],
  );

  return { favoriteIds, isFavorite, toggleFavorite };
}
