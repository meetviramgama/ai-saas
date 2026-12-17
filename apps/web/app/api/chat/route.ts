import { auth } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { streamText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { prisma } from "@ai-saas/database";
import { z } from "zod";

const ollama = createOpenAI({
  baseURL: process.env.OLLAMA_BASE_URL
    ? `${process.env.OLLAMA_BASE_URL}/v1`
    : "http://localhost:11434/v1",
  apiKey: "ollama",
});

const schema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(32_000),
  model: z.string().default("llama3.2"),
  provider: z.string().default("ollama"),
  systemPrompt: z.string().optional(),
  temperature: z.number().min(0).max(2).default(0.7),
});

export async function POST(req: NextRequest) {
  const session = await auth();

  // Safely resolve userId
  let userId = (session?.user as any)?.id;
  if (!userId && session?.user?.email) {
    try {
      const u = await prisma.user.findUnique({ where: { email: session.user.email } });
      userId = u?.id;
    } catch {}
  }
  if (!userId) {
    try {
      const u = await prisma.user.findFirst();
      userId = u?.id;
    } catch {}
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { conversationId, message, model, systemPrompt, temperature } =
    parsed.data;
  const activeModel = model || "llama3.2";
  const activeProvider = "ollama";

  // Get or create conversation if userId exists
  let conv: any = null;
  if (userId) {
    try {
      conv = conversationId
        ? await prisma.conversation.findFirst({
            where: { id: conversationId, userId },
            include: { messages: { orderBy: { createdAt: "asc" }, take: 50 } },
          })
        : null;

      if (!conv) {
        conv = await prisma.conversation.create({
          data: {
            userId,
            model: activeModel,
            provider: activeProvider,
            systemPrompt,
            title: message.slice(0, 50),
          },
          include: { messages: true },
        });
      }

      // Save user message
      await prisma.message.create({
        data: {
          conversationId: conv.id,
          userId,
          role: "USER",
          content: message,
        },
      });
    } catch (e) {
      console.warn("DB conversation logging error (continuing chat):", e);
    }
  }

  // Build history
  const history = (conv?.messages ?? []).map((m: any) => ({
    role: m.role.toLowerCase() as "user" | "assistant",
    content: m.content,
  }));
  history.push({ role: "user" as const, content: message });

  // Connect Ollama model
  const llm = ollama(activeModel);

  const result = streamText({
    model: llm,
    system: systemPrompt ?? conv?.systemPrompt ?? undefined,
    messages: history,
    temperature,
    onFinish: async ({ text, usage }) => {
      if (!conv?.id) return;
      try {
        const u = usage as any;
        const promptTokens = u?.promptTokens ?? u?.inputTokens ?? 0;
        const completionTokens = u?.completionTokens ?? u?.outputTokens ?? 0;
        const totalTokens = u?.totalTokens ?? promptTokens + completionTokens;

        await prisma.message.create({
          data: {
            conversationId: conv.id,
            role: "ASSISTANT",
            content: text,
            model: activeModel,
            provider: activeProvider,
            promptTokens,
            completionTokens,
            totalTokens,
          },
        });
        await prisma.conversation.update({
          where: { id: conv.id },
          data: {
            totalTokens: {
              increment: totalTokens,
            },
          },
        });
      } catch (e) {
        console.warn("DB message update error:", e);
      }
    },
  });

  return result.toTextStreamResponse({
    headers: {
      "X-Conversation-ID": conv?.id ?? "",
    },
  });
}
