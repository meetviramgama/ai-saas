"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  FileText, Upload, Search, Trash2, CheckCircle, Clock,
  AlertCircle, Database, Layers, RefreshCw,
  MessageSquare, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────

interface KBFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  status: "UPLOADING" | "PROCESSING" | "READY" | "FAILED";
  chunkCount: number;
  createdAt: string;
  errorMsg?: string | null;
}

interface SearchResult {
  chunkId: string;
  fileId: string;
  fileName: string;
  content: string;
  score: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function mimeLabel(mime: string): string {
  const map: Record<string, string> = {
    "application/pdf": "PDF",
    "text/plain": "TXT",
    "text/markdown": "MD",
    "text/csv": "CSV",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  };
  return map[mime] ?? mime.split("/").pop()?.toUpperCase() ?? "FILE";
}

const STATUS_META = {
  READY: { icon: CheckCircle, color: "text-green-500", label: "Indexed" },
  PROCESSING: { icon: Clock, color: "text-yellow-500", label: "Processing" },
  UPLOADING: { icon: Clock, color: "text-blue-500", label: "Uploading" },
  FAILED: { icon: AlertCircle, color: "text-destructive", label: "Failed" },
};

const EMBED_MODEL = "all-minilm";

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function KnowledgeBasePage() {
  const [files, setFiles] = useState<KBFile[]>([]);
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [activeTab, setActiveTab] = useState<"files" | "search" | "ask">("files");
  const [askQuery, setAskQuery] = useState("");
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askLoading, setAskLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchFiles = useCallback(async () => {
    try {
      const res = await fetch("/api/kb/files");
      if (!res.ok) throw new Error("Failed to load files");
      const data = await res.json();
      setFiles(data.files ?? []);
    } catch (err: any) {
      toast.error(`Failed to load files: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  // ─── Upload & Process (server-side) ───────────────────────────────────────

  const processFile = useCallback(async (file: File) => {
    // Optimistic placeholder while the server extracts + embeds
    const tempId = `temp-${Date.now()}-${file.name}`;
    setFiles((prev) => [
      {
        id: tempId,
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        status: "PROCESSING" as const,
        chunkCount: 0,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/kb/files", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));

      // Drop the placeholder
      setFiles((prev) => prev.filter((f) => f.id !== tempId));

      if (res.ok) {
        await fetchFiles();
        toast.success(`"${file.name}" indexed successfully — ${data.file.chunkCount} chunks`);
      } else if (data.file) {
        // Failed record persisted server-side — show it
        await fetchFiles();
        toast.error(`Failed to index "${file.name}": ${data.message}`);
      } else {
        throw new Error(data.message || "Upload failed");
      }
    } catch (err: any) {
      setFiles((prev) => prev.filter((f) => f.id !== tempId));
      toast.error(`Failed to index "${file.name}": ${err.message}`);
    }
  }, []);

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList) return;
      const allowedExts = [".pdf", ".docx", ".doc", ".txt", ".md", ".csv", ".json"];
      Array.from(fileList).forEach((f) => {
        const lower = f.name.toLowerCase();
        const ok = allowedExts.some((ext) => lower.endsWith(ext)) || f.type.startsWith("text/");
        if (ok) {
          processFile(f);
        } else {
          toast.error(`"${f.name}" — unsupported file type`);
        }
      });
    },
    [processFile]
  );

  // ─── Delete ────────────────────────────────────────────────────────────────

  function deleteFile(id: string) {
    if (!confirm("Delete this file and all its indexed chunks?")) return;
    fetch(`/api/kb/files/${id}`, { method: "DELETE" }).then(async (res) => {
      if (res.ok) {
        setFiles((prev) => prev.filter((f) => f.id !== id));
        toast.success("File deleted");
      } else {
        toast.error("Failed to delete file");
      }
    });
  }

  // ─── Semantic Search ───────────────────────────────────────────────────────

  async function searchChunks(query: string, mode: "search" | "ask") {
    const res = await fetch("/api/kb/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, mode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `API error ${res.status}`);
    }
    return res.json();
  }

  async function handleSearch() {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchResults(null);
    try {
      const data = await searchChunks(searchQuery, "search");
      setSearchResults(data.results);
      if (data.results.length === 0) toast.info("No relevant chunks found");
    } catch (err: any) {
      toast.error(`Search failed: ${err.message}`);
    } finally {
      setSearching(false);
    }
  }

  // ─── Ask AI (RAG) ─────────────────────────────────────────────────────────

  async function handleAsk() {
    if (!askQuery.trim()) return;
    setAskLoading(true);
    setAskAnswer(null);
    try {
      // Retrieve relevant context server-side from the indexed DB chunks
      const { context } = await searchChunks(askQuery, "ask");

      const systemPrompt = context
        ? `You are an intelligent knowledge base assistant. Answer the user's inquiry accurately based on the uploaded document context below.\nIf asked to summarize, provide a comprehensive, well-structured executive summary covering key sections, background, skills, and achievements.\n\nDOCUMENT CONTEXT:\n${context}`
        : "You are a helpful assistant. Note: No documents have been uploaded to the knowledge base yet.";

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: askQuery,
          model: "llama3.2",
          provider: "ollama",
          systemPrompt,
        }),
      });

      if (!res.ok) throw new Error(`API error ${res.status}`);

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No stream");
      const decoder = new TextDecoder();
      let answer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setAskAnswer(answer);
      }
    } catch (err: any) {
      toast.error(`Ask failed: ${err.message}`);
      setAskAnswer(`Error: ${err.message}`);
    } finally {
      setAskLoading(false);
    }
  }

  // ─── Computed ──────────────────────────────────────────────────────────────

  const filtered = files.filter(
    (f) => !search || f.name.toLowerCase().includes(search.toLowerCase())
  );
  const readyCount = files.filter((f) => f.status === "READY").length;
  const totalChunks = files.reduce((s, f) => s + f.chunkCount, 0);
  const totalSize = files.reduce((s, f) => s + f.size, 0);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b bg-background">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Base</h1>
          <p className="text-sm text-muted-foreground">
            Upload documents · embed with Ollama · semantic search + RAG · stored in your account
          </p>
        </div>
        <Button onClick={() => fileInputRef.current?.click()} className="gap-2">
          <Upload className="h-4 w-4" />
          Upload File
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.csv,.docx"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 px-6 py-4 border-b bg-muted/10">
        {[
          { icon: FileText, label: "Total Files", value: files.length },
          { icon: CheckCircle, label: "Indexed", value: readyCount },
          { icon: Layers, label: "Chunks", value: totalChunks },
          { icon: Database, label: "Storage", value: formatBytes(totalSize) },
        ].map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <Icon className="h-5 w-5 text-primary flex-shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-bold">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-6 py-2 border-b">
        {(["files", "search", "ask"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5",
              activeTab === tab
                ? "bg-background border shadow-sm text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab === "files" && <FileText className="h-3.5 w-3.5" />}
            {tab === "search" && <Search className="h-3.5 w-3.5" />}
            {tab === "ask" && <MessageSquare className="h-3.5 w-3.5" />}
            {tab === "files" ? "Files" : tab === "search" ? "Semantic Search" : "Ask AI (RAG)"}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">

        {/* ── Files Tab ── */}
        {activeTab === "files" && (
          <div className="max-w-4xl space-y-4">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => files.length === 0 && fileInputRef.current?.click()}
              className={cn(
                "rounded-xl border-2 border-dashed transition-colors",
                dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/20 hover:border-primary/40",
                files.length === 0 ? "p-16 cursor-pointer" : "p-4"
              )}
            >
              {files.length === 0 ? (
                <div className="flex flex-col items-center text-center">
                  <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                    <Upload className="h-7 w-7 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-1">Drop files here</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    or click to browse · PDFs, TXT, MD, CSV, DOCX
                  </p>
                  <p className="text-xs text-muted-foreground bg-muted rounded-full px-3 py-1">
                    Embedded with Ollama ({EMBED_MODEL}) · stored in your account
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Upload className="h-4 w-4" />
                  Drag &amp; drop more files here, or{" "}
                  <button
                    className="text-primary hover:underline"
                    onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                  >
                    browse
                  </button>
                </div>
              )}
            </div>

            {files.length > 0 && (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-background outline-none focus:ring-1 focus:ring-ring"
                    placeholder="Filter files..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="rounded-xl border bg-card overflow-hidden">
                  <div className="divide-y">
                    {filtered.length === 0 ? (
                      <div className="py-10 text-center text-muted-foreground text-sm">
                        No files match &quot;{search}&quot;
                      </div>
                    ) : (
                      filtered.map((file) => {
                        const meta = STATUS_META[file.status] ?? STATUS_META.FAILED;
                        const StatusIcon = meta.icon;
                        return (
                          <div key={file.id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/20 transition-colors">
                            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <span className="text-xs font-bold text-primary">
                                {mimeLabel(file.mimeType)}
                              </span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{file.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {formatBytes(file.size)}
                                {file.chunkCount > 0 && ` · ${file.chunkCount} chunks`}
                                {file.errorMsg && ` · ${file.errorMsg}`}
                              </p>
                            </div>
                            <div className={cn("flex items-center gap-1.5 text-xs font-medium", meta.color)}>
                              <StatusIcon className="h-3.5 w-3.5" />
                              {meta.label}
                            </div>
                            <button
                              onClick={() => deleteFile(file.id)}
                              className="p-1.5 text-muted-foreground hover:text-destructive transition-colors rounded-md hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="rounded-xl border bg-muted/20 p-4">
              <p className="text-sm font-medium mb-2">Supported formats</p>
              <div className="flex flex-wrap gap-2">
                {["PDF", "DOCX", "TXT", "MD", "CSV"].map((fmt) => (
                  <span key={fmt} className="px-2 py-0.5 rounded bg-background border text-xs font-mono">
                    .{fmt.toLowerCase()}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Embeddings via Ollama ({EMBED_MODEL}) · files and chunks stored in the database
              </p>
            </div>
          </div>
        )}

        {/* ── Semantic Search Tab ── */}
        {activeTab === "search" && (
          <div className="max-w-3xl space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-background outline-none focus:ring-1 focus:ring-ring"
                  placeholder="Search your knowledge base semantically..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
              </div>
              <Button onClick={handleSearch} disabled={searching || !searchQuery.trim()}>
                {searching ? <RefreshCw className="h-4 w-4 animate-spin" /> : "Search"}
              </Button>
            </div>

            {readyCount === 0 && (
              <div className="rounded-xl border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                No indexed files yet. Upload files in the Files tab first.
              </div>
            )}

            {searchResults !== null && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {searchResults.length} result{searchResults.length !== 1 ? "s" : ""} found
                </p>
                {searchResults.length === 0 ? (
                  <div className="rounded-xl border bg-muted/10 p-8 text-center text-muted-foreground text-sm">
                    No relevant chunks found for &quot;{searchQuery}&quot;
                  </div>
                ) : (
                  searchResults.map((result, i) => (
                    <div key={result.chunkId} className="rounded-xl border bg-card p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <FileText className="h-3.5 w-3.5" />
                          <span className="font-medium">{result.fileName}</span>
                          <span>· chunk {i + 1}</span>
                        </div>
                        {result.score < 1 && (
                          <Badge variant="secondary" className="text-xs">
                            {(result.score * 100).toFixed(0)}% match
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm leading-relaxed line-clamp-4">{result.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Ask AI (RAG) Tab ── */}
        {activeTab === "ask" && (
          <div className="max-w-3xl space-y-4">
            <div className="rounded-xl border bg-primary/5 border-primary/20 p-4 flex gap-3">
              <Sparkles className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground mb-1">RAG-powered answers</p>
                <p className="text-muted-foreground">
                  Ask questions and get AI answers grounded in your uploaded documents.
                  Relevant chunks are retrieved via Ollama embeddings, then llama3.2 generates the answer.
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <div className="flex-1 relative">
                <MessageSquare className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-background outline-none focus:ring-1 focus:ring-ring"
                  placeholder="Ask a question about your documents..."
                  value={askQuery}
                  onChange={(e) => setAskQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !askLoading && handleAsk()}
                />
              </div>
              <Button onClick={handleAsk} disabled={askLoading || !askQuery.trim()}>
                {askLoading
                  ? <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                  : <Sparkles className="h-4 w-4 mr-2" />}
                Ask
              </Button>
            </div>

            {askLoading && !askAnswer && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="flex gap-1">
                  <span className="h-2 w-2 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 bg-primary rounded-full animate-bounce" />
                </span>
                Retrieving context and generating answer…
              </div>
            )}

            {askAnswer && (
              <div className="rounded-xl border bg-card p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium pb-3 border-b">
                  <Sparkles className="h-4 w-4 text-primary" />
                  AI Answer
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{askAnswer}</p>
              </div>
            )}

            {readyCount === 0 && (
              <div className="rounded-xl border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                No indexed files yet. Upload files first to enable RAG-powered answers.
                <br />
                <span className="text-xs mt-1 block">(You can still ask general questions without document context)</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
