import { Component, type ReactNode } from 'react';
import { priceCart } from '@/lib/cart';
import type { Order } from '@/lib/orders';
import type { Product } from '@/lib/products';
import type { OutfitResult, ShopMessage } from '@/lib/tools';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

type Part = ShopMessage['parts'][number];
type ToolPart = Extract<Part, { type: `tool-${string}` }>;

export const isToolPart = (part: Part): part is ToolPart => part.type.startsWith('tool-');

export interface CardActions {
  ask: (text: string) => void;
  decide: (approvalId: string, approved: boolean) => void;
}

/** If one card crashes, only that card shows an error. The chat keeps working. */
export class CardBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p className="error">This result could not be shown.</p> : this.props.children;
  }
}

/** A tool part moves through states. Each state needs its own UI. */
export function ToolCard({ part, actions }: { part: ToolPart; actions: CardActions }) {
  if (part.state === 'output-error') return <p className="error">{part.errorText}</p>;
  if (part.state === 'output-denied') return <p className="card">You did not approve this order.</p>;
  if (part.type === 'tool-placeOrder' && part.state === 'approval-requested')
    return <OrderApproval part={part} decide={actions.decide} />;
  if (part.state !== 'output-available') return <Loading type={part.type} />;

  switch (part.type) {
    case 'tool-searchProducts':
      return <ProductCards products={part.output} onAsk={actions.ask} />;
    case 'tool-compareProducts':
      return <CompareTable products={part.output} />;
    case 'tool-getOrderStatus':
      return <OrderCard order={part.output} />;
    case 'tool-buildOutfit':
      return <OutfitCard outfit={part.output} />;
    case 'tool-addToCart':
      return <p className="muted">✓ Added to cart</p>;
    case 'tool-readCart':
      return null;
    case 'tool-placeOrder':
      return <p className="card"><strong>Order {part.output.orderId} placed</strong> {inr.format(part.output.total)}</p>;
  }
}

/** Similar size as the real card, so the page does not jump when data arrives. */
function Loading({ type }: { type: ToolPart['type'] }) {
  const labels: Partial<Record<ToolPart['type'], string>> = {
    'tool-searchProducts': 'Searching products',
    'tool-compareProducts': 'Comparing products',
    'tool-getOrderStatus': 'Checking your order',
    'tool-placeOrder': 'Placing the order',
  };
  if (!labels[type]) return null;
  return (
    <div role="status">
      <p className="muted">{labels[type]}…</p>
      <div className="skeleton" style={{ height: 120 }} />
    </div>
  );
}

type ApprovalPart = Extract<ToolPart, { type: 'tool-placeOrder'; state: 'approval-requested' }>;

/** Shows exactly what will happen, with prices from our own data and not from the model. */
function OrderApproval({ part, decide }: { part: ApprovalPart; decide: CardActions['decide'] }) {
  const { lines, total } = priceCart(part.input.items);
  return (
    <div className="card approve" role="group" aria-label="Approve order">
      <strong>Place this order?</strong>
      <ul className="lines">
        {lines.map((l) => (
          <li key={l.product.id}>
            <span>{l.quantity} × {l.product.name}</span>
            <span>{inr.format(l.product.price * l.quantity)}</span>
          </li>
        ))}
        <li>
          <strong>Total</strong>
          <strong>{inr.format(total)}</strong>
        </li>
      </ul>
      <div className="suggestions">
        <button className="btn primary" onClick={() => decide(part.approval.id, true)}>Place order</button>
        <button className="btn" onClick={() => decide(part.approval.id, false)}>Not now</button>
      </div>
    </div>
  );
}

function OutfitCard({ outfit }: { outfit: OutfitResult }) {
  return (
    <div className="card" aria-busy={!outfit.done}>
      <div className="lines-head" role="status">
        <strong>{outfit.status}{outfit.done ? '' : '…'}</strong>
        <span>{inr.format(outfit.total)}</span>
      </div>
      <progress max={4} value={outfit.done ? 4 : outfit.products.length} aria-label="Progress" />
      <ul className="lines">
        {outfit.products.map((p) => (
          <li key={p.id}>
            <span>{p.name} <span className="muted">{p.category}</span></span>
            <span>{inr.format(p.price)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProductCards({ products, onAsk }: { products: Product[]; onAsk: (text: string) => void }) {
  if (!products.length) return <p className="card">No products found.</p>;
  return (
    <div>
      <ul className="cards">
        {products.map((p) => (
          <li key={p.id} className="card">
            <div className={`swatch c-${p.color}`} aria-hidden />
            <strong>{p.name}</strong>
            <span>
              {inr.format(p.price)} <span className="muted">{p.rating} ★</span>
            </span>
            <button className="btn" onClick={() => onAsk(`Add ${p.name} to my cart`)}>Add</button>
          </li>
        ))}
      </ul>
      {products.length > 1 && (
        // A button in a card sends a normal message, so the chat stays the single source of truth
        <button className="btn" onClick={() => onAsk(`Compare ${products[0].name} and ${products[1].name}`)}>
          Compare the top two
        </button>
      )}
    </div>
  );
}

function CompareTable({ products }: { products: Product[] }) {
  if (products.length < 2) return <p className="card">I could not find both products.</p>;
  const rows: Array<[string, (p: Product) => string]> = [
    ['Price', (p) => inr.format(p.price)],
    ['Rating', (p) => `${p.rating} ★`],
    ['Color', (p) => p.color],
    ['Type', (p) => p.category],
  ];
  return (
    <div className="card scroll">
      <table>
        <thead>
          <tr>
            <td />
            {products.map((p) => (
              <th key={p.id} scope="col">{p.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {products.map((p) => (
                <td key={p.id}>{value(p)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  return (
    <div className="card">
      <strong>
        Order {order.id}: {order.item}
      </strong>
      <ol className="track">
        {order.steps.map((s) => (
          <li key={s.label} className={s.done ? 'done' : ''}>
            {s.label}
            <span className="sr-only">{s.done ? ' (done)' : ' (not yet)'}</span>
          </li>
        ))}
      </ol>
      <span className="muted">Arrival: {order.eta}</span>
    </div>
  );
}
