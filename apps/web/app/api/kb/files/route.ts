import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@ai-saas/database";
import { extractText, chunkText, embedText } from "@/lib/kb";

const MAX_FILE_MB = 25;

function serializeFile(f: {
  id: string;
  name: string;
  mimeType: string;
  size: bigint;
  status: string;
  chunkCount: number | null;
  createdAt: Date;
  errorMsg: string | null;
}) {
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    size: Number(f.size),
    status: f.status as "UPLOADING" | "PROCESSING" | "READY" | "FAILED",
    chunkCount: f.chunkCount ?? 0,
    createdAt: f.createdAt.toISOString(),
    errorMsg: f.errorMsg ?? null,
  };
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.file.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ files: rows.map(serializeFile) });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ message: "Invalid upload" }, { status: 400 });
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ message: "No file uploaded" }, { status: 400 });
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return NextResponse.json(
      { message: `File exceeds ${MAX_FILE_MB}MB limit` },
      { status: 413 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Create the DB record up front so failures are visible in the UI
  const record = await prisma.file.create({
    data: {
      userId: session.user.id,
      name: file.name || "unknown",
      mimeType: file.type || "application/octet-stream",
      size: BigInt(buffer.length),
      url: "",
      s3Key: "",
      status: "PROCESSING",
    },
  });

  try {
    const { text } = await extractText(record.name, buffer);
    if (!text || !text.trim()) {
      throw new Error("No readable text found in file");
    }

    const chunks = chunkText(text);
    if (chunks.length === 0) {
      throw new Error("No text content found in file");
    }

    // Chunk, embed via Ollama, and persist — embedding is stored in the
    // metadata column because the vector(1536) column dims don't match the
    // local all-minilm model (384 dims).
    let embedded = 0;
    const rows = [] as {
      fileId: string;
      content: string;
      chunkIndex: number;
      metadata: { embedding: number[] };
    }[];

    for (let i = 0; i < chunks.length; i++) {
      const data: (typeof rows)[number] = {
        fileId: record.id,
        content: chunks[i],
        chunkIndex: i,
        metadata: { embedding: [] },
      };
      try {
        data.metadata = { embedding: await embedText(chunks[i]) };
        embedded++;
      } catch {
        // Embedding is optional — keyword fallback still works in search
      }
      rows.push(data);
    }

    await prisma.chunk.createMany({ data: rows });

    const updated = await prisma.file.update({
      where: { id: record.id },
      data: { status: "READY", chunkCount: rows.length },
    });

    return NextResponse.json(
      { file: serializeFile(updated), embedded },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("KB processing failed:", err);
    const failed = await prisma.file.update({
      where: { id: record.id },
      data: { status: "FAILED", errorMsg: err.message || "Processing failed" },
    });
    return NextResponse.json(
      { message: `Failed to index "${record.name}": ${err.message}`, file: serializeFile(failed) },
      { status: 500 }
    );
  }
}
