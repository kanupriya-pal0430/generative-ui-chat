import { PRODUCTS, type Product } from './products';

export interface CartItem {
  productId: string;
  quantity: number;
}

export function addItem(cart: CartItem[], productId: string, quantity: number): CartItem[] {
  if (!PRODUCTS.some((p) => p.id === productId)) throw new Error('This product does not exist. Search first.');
  const old = cart.find((i) => i.productId === productId);
  if (!old) return [...cart, { productId, quantity }];
  return cart.map((i) => (i === old ? { ...i, quantity: Math.min(i.quantity + quantity, 10) } : i));
}

/**
 * Used on the server AND in the browser. Prices always come from our own data.
 * If the model or the browser could send a price, someone would buy a watch for 1 rupee.
 */
export function priceCart(items: CartItem[]): { lines: Array<{ product: Product; quantity: number }>; total: number } {
  const lines = items.flatMap(({ productId, quantity }) => {
    const product = PRODUCTS.find((p) => p.id === productId);
    return product ? [{ product, quantity }] : [];
  });
  return { lines, total: lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0) };
}
