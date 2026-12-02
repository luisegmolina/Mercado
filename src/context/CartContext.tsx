import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { CartItem, Product } from '../types';

interface StoreCartGroup {
  storeId: string;
  storeName: string;
  storeSlug: string;
  storeWhatsapp: string;
  items: CartItem[];
  totalCup: number;
  totalUsd: number;
}

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  groupedByStore: StoreCartGroup[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: Product, qty?: number) => void;
  updateQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  clearStore: (storeId: string) => void;
  clearAll: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback((product: Product, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const maxStock = product.stock !== null && product.stock > 0 ? product.stock : 99;
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(maxStock, i.quantity + qty) }
            : i,
        );
      }
      return [...prev, { product, quantity: Math.max(1, qty) }];
    });
  }, []);

  const updateQty = useCallback((productId: string, qty: number) => {
    setItems((prev) => {
      if (qty <= 0) return prev.filter((i) => i.product.id !== productId);
      return prev.map((i) => {
        if (i.product.id !== productId) return i;
        const maxStock = i.product.stock !== null && i.product.stock > 0 ? i.product.stock : 99;
        return { ...i, quantity: Math.min(maxStock, qty) };
      });
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearStore = useCallback((storeId: string) => {
    setItems((prev) => prev.filter((i) => i.product.store_id !== storeId));
  }, []);

  const clearAll = useCallback(() => setItems([]), []);

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items],
  );

  const groupedByStore = useMemo<StoreCartGroup[]>(() => {
    const map = new Map<string, StoreCartGroup>();
    for (const item of items) {
      const storeId = item.product.store_id;
      let group = map.get(storeId);
      if (!group) {
        group = {
          storeId,
          storeName: item.product.store_name || 'Tienda',
          storeSlug: item.product.store_slug || '',
          storeWhatsapp: item.product.store_whatsapp || '',
          items: [],
          totalCup: 0,
          totalUsd: 0,
        };
        map.set(storeId, group);
      }
      group.items.push(item);
      if (item.product.price_cup) group.totalCup += item.product.price_cup * item.quantity;
      if (item.product.price_usd) group.totalUsd += item.product.price_usd * item.quantity;
    }
    return Array.from(map.values());
  }, [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalCount,
      groupedByStore,
      isOpen,
      openCart,
      closeCart,
      addItem,
      updateQty,
      removeItem,
      clearStore,
      clearAll,
    }),
    [
      items,
      totalCount,
      groupedByStore,
      isOpen,
      openCart,
      closeCart,
      addItem,
      updateQty,
      removeItem,
      clearStore,
      clearAll,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
