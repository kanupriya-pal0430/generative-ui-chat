'use client';

import { useChat } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
} from 'ai';
import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { priceCart } from '@/lib/cart';
import type { ShopMessage } from '@/lib/tools';
import { useCart } from '@/lib/use-cart';
import { CardBoundary, isToolPart, ToolCard } from './tool-cards';

const SUGGESTIONS = [
  'Build me an outfit for 9000',
  'Where is order 1001, and show me red shoes',
  'Compare Trail Runner and Marathon Pro',
];
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const transport = new DefaultChatTransport<ShopMessage>({ api: '/api/chat' });

export function Chat({ isDemo }: { isDemo: boolean }) {
  const cart = useCart();
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, addToolOutput, addToolApprovalResponse, status, stop, error, regenerate } =
    useChat<ShopMessage>({
      transport,
      // Go on by itself after a browser tool has a result, or after the user approved or rejected
      sendAutomaticallyWhen: (chat) =>
        lastAssistantMessageIsCompleteWithToolCalls(chat) || lastAssistantMessageIsCompleteWithApprovalResponses(chat),
      onToolCall({ toolCall }) {
        if (toolCall.dynamic) return;
        const { toolCallId } = toolCall;
        // No await in this function: waiting here would block the stream
        if (toolCall.toolName === 'readCart') {
          void addToolOutput({ tool: 'readCart', toolCallId, output: { items: cart.read() } });
        }
        if (toolCall.toolName === 'addToCart') {
          try {
            cart.add(toolCall.input.productId, toolCall.input.quantity);
            const itemsInCart = cart.read().reduce((n, i) => n + i.quantity, 0);
            void addToolOutput({ tool: 'addToCart', toolCallId, output: { itemsInCart } });
          } catch (e) {
            void addToolOutput({
              tool: 'addToCart', toolCallId, state: 'output-error',
              errorText: e instanceof Error ? e.message : 'Could not add this product.',
            });
          }
        }
      },
      onFinish({ message }) {
        const last = message.parts.findLast((p) => p.type === 'tool-placeOrder');
        if (last?.state === 'output-available') cart.clear();
      },
    });

  const busy = status === 'submitted' || status === 'streaming';
  const waiting = messages.at(-1)?.parts.some((p) => isToolPart(p) && p.state === 'approval-requested') ?? false;
  const { total } = priceCart(cart.items);
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);

  useEffect(() => {
    // Braces matter: newer browsers return a promise here, and an effect must not return one
    void endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const ask = (text: string) => {
    if (busy || waiting || !text.trim()) return;
    void sendMessage({ text });
    setInput('');
  };
  const actions = {
    ask,
    decide: (id: string, approved: boolean) =>
      void addToolApprovalResponse({ id, approved, reason: approved ? undefined : 'The user said no.' }),
  };

  return (
    <main className="chat">
      <header className="chat-head">
        <h1>Shop assistant</h1>
        <button className="btn" disabled={!count || busy || waiting} onClick={() => ask('Checkout')}>
          {count ? `Checkout: ${count} items, ${inr.format(total)}` : 'Cart is empty'}
        </button>
      </header>
      {isDemo && <p className="demo-note">Demo mode: rules choose the tool, not AI. Add an API key in .env.local.</p>}

      <div className="messages">
        {!messages.length && (
          <div className="empty">
            <p>Ask about products, an outfit or an order. Answers come back as real UI, not only text.</p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="btn" onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? 'msg user' : 'msg parts'}>
            {/* One message has many parts: text, then a tool card, then text again */}
            {m.parts.map((part, i) => {
              if (part.type === 'text')
                return m.role === 'user' ? part.text : <div key={i} className="md"><Markdown>{part.text}</Markdown></div>;
              if (isToolPart(part))
                return (
                  <CardBoundary key={part.toolCallId}>
                    <ToolCard part={part} actions={actions} />
                  </CardBoundary>
                );
              return null;
            })}
          </div>
        ))}
        {status === 'submitted' && <p className="muted">Thinking…</p>}
        <div ref={endRef} />
      </div>

      {error && (
        <p className="error" role="alert">
          Something went wrong. <button className="btn" onClick={() => regenerate()}>Retry</button>
        </p>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          className="field"
          aria-label="Message"
          placeholder={waiting ? 'Answer the order question first' : 'Show me blue jackets'}
          disabled={waiting}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {busy ? (
          <button type="button" className="btn danger" onClick={() => stop()}>Stop</button>
        ) : (
          <button className="btn primary" disabled={waiting || !input.trim()}>Send</button>
        )}
      </form>
    </main>
  );
}
