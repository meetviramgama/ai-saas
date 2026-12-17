import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { prompt, model = "all-minilm" } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt required" }, { status: 400 });
    }

    const ollamaUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
    const res = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Ollama error: ${errText}` }, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json({ embedding: data.embedding });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Embedding generation failed" }, { status: 500 });
  }
}
