import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@ai-saas/database";
import { embedText, cosineSimilarity } from "@/lib/kb";

interface Result {
  chunkId: string;
  fileId: string;
  fileName: string;
  content: string;
  score: number;
}

const BROAD_QUERY_RE =
  /summar|overview|explain|brief|about|tell me|who is|what is|profile|candidate|resume/i;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { query, topK = 6, mode = "search" } = (await req.json().catch(() => ({}))) as {
    query?: string;
    topK?: number;
    mode?: "search" | "ask";
  };

  if (!query || !query.trim()) {
    return NextResponse.json({ message: "Query required" }, { status: 400 });
  }

  const chunks = await prisma.chunk.findMany({
    where: { file: { userId: session.user.id } },
    orderBy: { chunkIndex: "asc" },
    include: { file: { select: { name: true } } },
  });

  if (chunks.length === 0) {
    return NextResponse.json({ results: [] as Result[], context: "" });
  }

  // embedding lives in the JSON metadata column (see kb/files route)
  const all = chunks.map((c) => {
    const embedding = ((c.metadata as { embedding?: number[] })?.embedding as number[]) ?? [];
    return {
      chunkId: c.id,
      fileId: c.fileId,
      fileName: c.file.name,
      content: c.content,
      score: 0,
      embedding,
    };
  });

  let results = [] as Result[];

  // 1. Semantic search when embeddings are available
  const ranked = all.filter((c) => c.embedding.length > 0);
  if (ranked.length > 0) {
    try {
      const queryEmb = await embedText(query);
      for (const c of ranked) c.score = cosineSimilarity(queryEmb, c.embedding);
      results = [...ranked]
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map(({ embedding: _e, ...r }) => r);
    } catch {
      results = [];
    }
  }

  // 2. Fallback: keyword match, or first chunks so RAG always has context
  const minScore = mode === "ask" ? 0.35 : 0.25;
  if (results.length === 0 || results.every((r) => r.score < minScore)) {
    const q = query.toLowerCase();
    let fallback: Result[] = all
      .filter((c) =>
        q.split(/\s+/).some((w) => w.length > 3 && c.content.toLowerCase().includes(w))
      )
      .slice(0, topK)
      .map(({ embedding: _e, score: _s, ...r }) => ({ ...r, score: 0.5 }));

    if (fallback.length === 0 && mode === "ask" && BROAD_QUERY_RE.test(query)) {
      fallback = all.slice(0, 6);
    }
    results = fallback;
  }

  const context = results
    .map((r, i) => `[Source ${i + 1} - ${r.fileName}]:\n${r.content}`)
    .join("\n\n---\n\n");

  return NextResponse.json({ results, context });
}
