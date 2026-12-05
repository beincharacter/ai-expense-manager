import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { NextResponse } from "next/server";
import { chatRequestSchema } from "@/lib/ai/schemas";
import { ASSISTANT_SYSTEM_PROMPT, buildUserPrompt } from "@/lib/ai/prompts";

export async function POST(req: Request) {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return NextResponse.json(
      {
        error:
          "AI assistant is not configured. Set the GOOGLE_GENERATIVE_AI_API_KEY environment variable on the server to enable it.",
      },
      { status: 503 }
    );
  }

  let parsed;
  try {
    const body = await req.json();
    parsed = chatRequestSchema.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { question, context, history } = parsed;

  try {
    const { text } = await generateText({
      model: google("gemini-3.5-flash-lite"),
      system: ASSISTANT_SYSTEM_PROMPT,
      messages: [
        ...(history ?? []).map((h) => ({ role: h.role, content: h.content }) as const),
        { role: "user", content: buildUserPrompt(question, JSON.stringify(context)) },
      ],
    });

    return NextResponse.json({ answer: text });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI request failed." },
      { status: 502 }
    );
  }
}
