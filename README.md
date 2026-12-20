# Generative UI Chat

A shop assistant that answers with React components and can fill a cart and place an order, but only after the user approves.

![Screenshot](docs/screenshot.png)

**Stack:** Next.js, React, TypeScript, Vercel AI SDK, Zod, Vitest

## Features

- Four kinds of tools: server, slow server with live progress, browser, and approval
- Approvals are signed, so a changed browser cannot fake one
- Prices always come from server data, never from the model
- Runs unrelated tools at the same time
- If one card crashes, the chat keeps working

## How it works

```
tool                 runs where          UI
searchProducts       server              cards
buildOutfit          server, streams     card that fills step by step
addToCart, readCart  browser             cart
placeOrder           server, after a     approval card, then receipt
                     signed approval
```

| File | What it does |
| --- | --- |
| `lib/tools.ts` | All tools |
| `lib/cart.ts` | Cart and prices |
| `app/api/chat/route.ts` | Approval rules and secret |
| `components/tool-cards.tsx` | One UI per tool and state |
| `components/chat.tsx` | Browser tools and the automatic loop |

## Run it

Needs Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without an API key the app runs in demo mode, with a rule-based stand-in for the model.

For real AI answers, copy `.env.example` to `.env.local` and add an OpenAI or Anthropic key.

```bash
npm test
npm run build
```

## Limits

- Orders are a demo. Nothing is bought or saved
- No login, so any sample order can be opened
- Set TOOL_APPROVAL_SECRET when you deploy, or approvals fail when another server answers
