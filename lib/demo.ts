import { createDemoModel, lastUserText, toolResults } from './demo-model';
import { CATEGORIES, COLORS, PRODUCTS } from './products';

/** Rules that choose tools, so you can see every card without an API key. */
export const demoModel = createDemoModel((prompt) => {
  const q = lastUserText(prompt).toLowerCase();
  const results = toolResults(prompt);
  const last = results.at(-1);

  if (last) {
    const value = last.value as Record<string, unknown> | unknown[] | string | null;
    if (last.name === 'readCart') {
      const items = (value as { items: unknown[] }).items;
      return items.length ? { toolCalls: [{ name: 'placeOrder', input: { items } }] } : { text: 'Your cart is empty. Add something first.' };
    }
    if (last.name === 'placeOrder')
      return { text: value && typeof value === 'object' ? 'Thank you. This is a demo, so nothing was really bought.' : 'Okay, I did not place the order.' };
    if (last.name === 'addToCart') return { text: 'Added. Say "checkout" when you are ready.' };
    if (last.name === 'buildOutfit') return { text: 'I chose the best rated items that fit your budget.' };
    if (results.length > 1) return { text: 'Here are both answers.' };
    if (last.name === 'getOrderStatus')
      return { text: typeof value === 'string' ? 'I could not find that order. Please check the number. Sample orders are 1001, 1002 and 1003.' : 'Here is the latest status of your order.' };
    if (Array.isArray(value) && !value.length) return { text: 'Nothing matches that. Try a higher price or another color.' };
    return { text: last.name === 'compareProducts' ? 'The table shows the main differences.' : 'These are the best rated matches.' };
  }

  if (/check ?out|place (the |my )?order|buy (it|now|this)/.test(q)) return { toolCalls: [{ name: 'readCart', input: {} }] };
  if (q.includes('outfit')) return { toolCalls: [{ name: 'buildOutfit', input: { budget: Number(q.match(/\d{3,}/)?.[0] ?? 8000) } }] };

  const named = PRODUCTS.filter((p) => q.includes(p.name.toLowerCase()));
  if (/\badd\b/.test(q) && named[0]) return { toolCalls: [{ name: 'addToCart', input: { productId: named[0].id, quantity: 1 } }] };
  if (named.length >= 2) return { toolCalls: [{ name: 'compareProducts', input: { names: named.slice(0, 3).map((p) => p.name) } }] };

  const toolCalls = [];
  const orderId = q.match(/order\D*(\d{4})\b/)?.[1];
  if (orderId) toolCalls.push({ name: 'getOrderStatus', input: { orderId } });
  const category = CATEGORIES.find((c) => new RegExp(`\\b${c.replace(/(?<=ch)es$|s$/, '')}`).test(q)) ?? null;
  const color = COLORS.find((c) => new RegExp(`\\b${c}\\b`).test(q)) ?? null;
  if (category || color) {
    const maxPrice = Number(q.match(/(?:under|below)\D*(\d+)/)?.[1]) || null;
    toolCalls.push({ name: 'searchProducts', input: { category, color, maxPrice } });
  }
  if (toolCalls.length) return { toolCalls };
  return { text: 'This is demo mode. Ask for a product, an outfit, or order 1001. You can also say "add Trail Runner" and "checkout".' };
});
