import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

// ─── Text extraction ──────────────────────────────────────────────────────────

export interface ExtractedText {
  text: string;
  length: number;
  filename: string;
}

export async function extractText(
  filename: string,
  buffer: Buffer
): Promise<ExtractedText> {
  const ext = path.extname(filename || "document").toLowerCase();

  // Plain text formats can be parsed in Node directly
  if ([".txt", ".md", ".csv", ".json"].includes(ext)) {
    const text = buffer.toString("utf-8");
    return { text, length: text.length, filename };
  }

  // For PDF, DOCX, etc., run the Python extractor with pypdf / python-docx
  const safeName = (filename || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
  const tempPath = path.join(os.tmpdir(), `kb_upload_${Date.now()}_${safeName}`);
  await fs.writeFile(tempPath, buffer);

  try {
    const scriptPath = path.resolve(process.cwd(), "../../apps/api/extract_text.py");
    const pythonPath = path.resolve(process.cwd(), "../../apps/api/.venv/bin/python");

    let pythonBin = pythonPath;
    try {
      await fs.access(pythonPath);
    } catch {
      pythonBin = "python3";
    }

    const { stdout } = await execFileAsync(pythonBin, [scriptPath, tempPath], {
      maxBuffer: 20 * 1024 * 1024,
    });

    const parsed = JSON.parse(stdout);
    if (parsed.error && !parsed.text) {
      throw new Error(parsed.error);
    }

    return {
      text: parsed.text || "",
      length: parsed.length || (parsed.text || "").length,
      filename,
    };
  } finally {
    fs.unlink(tempPath).catch(() => {});
  }
}

// ─── Embeddings (Ollama) ──────────────────────────────────────────────────────

export async function embedText(prompt: string): Promise<number[]> {
  const ollamaUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
  const model = process.env.EMBEDDING_MODEL || "all-minilm";
  const res = await fetch(`${ollamaUrl}/api/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Ollama error: ${errText}`);
  }
  const data = await res.json();
  if (!data.embedding) throw new Error("No embedding returned from Ollama");
  return data.embedding as number[];
}

// ─── Chunking ─────────────────────────────────────────────────────────────────

export function chunkText(text: string, size = 350, overlap = 40): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    const chunk = words.slice(i, i + size).join(" ");
    if (chunk.trim()) chunks.push(chunk);
    i += size - overlap;
  }
  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}
