'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { addItem, type CartItem } from './cart';

const KEY = 'shop:cart';

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);
  // Two tool calls can arrive before React renders again, so tools read the newest cart from a ref
  const ref = useRef<CartItem[]>([]);

  const save = useCallback((next: CartItem[]) => {
    ref.current = next;
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage blocked: the cart works until reload
    }
  }, []);

  useEffect(() => {
    try {
      save(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    } catch {
      // broken data: empty cart
    }
  }, [save]);

  return {
    items,
    read: () => ref.current,
    add: (productId: string, quantity: number) => save(addItem(ref.current, productId, quantity)),
    clear: () => save([]),
  };
}
