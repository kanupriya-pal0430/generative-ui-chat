import { tool, type InferUITools, type UIMessage } from 'ai';
import { z } from 'zod';
import { priceCart } from './cart';
import { ORDERS } from './orders';
import { CATEGORIES, COLORS, PRODUCTS, type Product } from './products';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cartItems = z
  .array(z.object({ productId: z.string(), quantity: z.number().int().min(1).max(10) }))
  .min(1)
  .max(20);

export type OutfitResult = { status: string; products: Product[]; total: number; done: boolean };

/** Four kinds of tools. Each kind runs in a different place. */
export const tools = {
  // 1. Normal server tool: runs at once, returns one result
  searchProducts: tool({
    description: 'Find products in the store. The user sees the results as cards.',
    inputSchema: z.object({
      category: z.enum(CATEGORIES).nullable(),
      color: z.enum(COLORS).nullable(),
      maxPrice: z.number().nullable().describe('INR'),
    }),
    execute: async ({ category, color, maxPrice }) =>
      PRODUCTS.filter(
        (p) =>
          (!category || p.category === category) &&
          (!color || p.color === color) &&
          (maxPrice === null || p.price <= maxPrice),
      )
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 4),
  }),
  compareProducts: tool({
    description: 'Compare 2 or 3 products by exact name. The user sees a table.',
    inputSchema: z.object({ names: z.array(z.string()).min(2).max(3) }),
    execute: async ({ names }) =>
      names.flatMap((n) => PRODUCTS.find((p) => p.name.toLowerCase() === n.toLowerCase()) ?? []),
  }),
  getOrderStatus: tool({
    description: 'Get the delivery status of an order by its number.',
    inputSchema: z.object({ orderId: z.string() }),
    execute: async ({ orderId }) => {
      const order = ORDERS.find((o) => o.id === orderId);
      // The model reads this message and can explain it to the user
      if (!order) throw new Error(`Order ${orderId} was not found.`);
      return order;
    },
  }),

  // 2. Slow server tool: each yield updates the card, the last one is the real result
  buildOutfit: tool({
    description: 'Put together a full outfit (shoes, shirt, jacket, bag) within a budget in INR.',
    inputSchema: z.object({ budget: z.number().min(1) }),
    async *execute({ budget }): AsyncGenerator<OutfitResult> {
      const products: Product[] = [];
      let left = budget;
      const wanted = ['shoes', 'shirts', 'jackets', 'bags'] as const;
      for (const [i, category] of wanted.entries()) {
        const total = budget - left;
        yield { status: `Choosing ${category}`, products: [...products], total, done: false };
        await sleep(500); // a real shop would check stock and sizes here
        // Keep enough money for the cheapest item of every category that is still open
        const reserve = wanted.slice(i + 1).reduce((sum, c) => sum + cheapest(c), 0);
        const pick = PRODUCTS.filter((p) => p.category === category && p.price <= left - reserve).sort((a, b) => b.rating - a.rating)[0];
        if (pick) {
          products.push(pick);
          left -= pick.price;
        }
      }
      const status = products.length === wanted.length ? 'Outfit ready' : 'This budget is too small for a full outfit';
      yield { status, products, total: budget - left, done: true };
    },
  }),

  // 3. Browser tools: no execute, because the cart lives in the browser. See components/chat.tsx
  addToCart: tool({
    description: 'Add a product to the cart. Use the product id from a search result.',
    inputSchema: z.object({ productId: z.string(), quantity: z.number().int().min(1).max(10) }),
    outputSchema: z.object({ itemsInCart: z.number() }),
  }),
  readCart: tool({
    description: 'Read the current cart. Always call this before placeOrder.',
    inputSchema: z.object({}),
    outputSchema: z.object({ items: z.array(z.object({ productId: z.string(), quantity: z.number() })) }),
  }),

  // 4. Sensitive server tool: runs only after the user approves. See the route
  placeOrder: tool({
    description: 'Buy the items. The user must approve. Use the exact items from readCart.',
    inputSchema: z.object({ items: cartItems }),
    execute: async ({ items }) => {
      const { lines, total } = priceCart(items);
      if (lines.length !== items.length) throw new Error('A product in this order no longer exists.');
      // Demo only: nothing is bought and nothing is saved
      return { orderId: `D-${Math.floor(1000 + Math.random() * 9000)}`, total };
    },
  }),
};

const cheapest = (category: Product['category']) =>
  Math.min(...PRODUCTS.filter((p) => p.category === category).map((p) => p.price));

/** Gives every tool part in the UI its exact input and output type. */
export type ShopMessage = UIMessage<never, never, InferUITools<typeof tools>>;
