import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from 'ai';
import { demoModel } from '@/lib/demo';
import { getModel } from '@/lib/model';
import { tools, type ShopMessage } from '@/lib/tools';
import { createRateLimiter, limitResponse } from '@/lib/rate-limit';

export const maxDuration = 60;

// Signs every approval request. Without it, a changed browser could send "approved" for an order
// the user never saw. The random value works for one server process. Set the variable when you deploy.
const APPROVAL_SECRET = process.env.TOOL_APPROVAL_SECRET || crypto.randomUUID();

const INSTRUCTIONS = `You are a shopping assistant for an Indian store. Prices are in INR.
Use the tools for every fact about products and orders. Never invent a product, price or status.
The user already sees tool results as cards, so do not repeat them. Add one or two short sentences.
If the user asks for two unrelated things, call both tools at the same time.
Buy only when the user asks for it. If the user rejects an order, do not try again.`;

// One question can need several requests, because every browser tool and approval sends one more
const allow = createRateLimiter(20, 1 / 3);

export async function POST(request: Request) {
  const blocked = limitResponse(request, allow);
  if (blocked) return blocked;
  const body = await request.json().catch(() => null);
  // Messages come from the browser, so check their shape and the tool data in them
  const checked = await safeValidateUIMessages<ShopMessage>({ messages: body?.messages, tools });
  if (!checked.success || checked.data.length > 60) {
    return Response.json({ error: 'Invalid messages' }, { status: 400 });
  }

  const result = streamText({
    model: getModel(demoModel),
    instructions: INSTRUCTIONS,
    messages: await convertToModelMessages(checked.data),
    tools,
    toolApproval: { placeOrder: 'user-approval' },
    experimental_toolApprovalSecret: APPROVAL_SECRET,
    // Step 1: the model calls a tool. Step 2: it reads the result and answers.
    // The limit stops an endless loop, which would also be an endless bill.
    stopWhen: isStepCount(5),
    abortSignal: request.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Adds new steps to the same assistant message after an approval or a browser tool
      originalMessages: checked.data,
      onError: (error) => {
        console.error(error);
        return error instanceof Error && error.message.startsWith('Order ')
          ? error.message
          : 'Something went wrong. Please try again.';
      },
    }),
  });
}
