import { Bot, Brain, Code2, Shield, Sparkles, Zap } from "lucide-react";

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="container py-24 md:py-32 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm text-muted-foreground mb-8 bg-muted/50">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Production-ready AI SaaS
        </div>
        <h1 className="text-4xl md:text-7xl font-bold tracking-tight mb-6 leading-tight">
          AI SaaS{" "}
          <span className="gradient-text">10x faster</span>
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          AI chat, authentication, billing, vector search, agents, and
          everything you need in one place.
        </p>
      </section>

      {/* Features */}
      <section id="features" className="container py-24 border-t">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">
            Everything you need to ship
          </h2>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            Stop reinventing the wheel. Start with a battle-tested foundation
            and focus on what makes your product unique.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((feature) => (
            <FeatureCard key={feature.title} {...feature} />
          ))}
        </div>
      </section>

      {/* Tech stack */}
      <section className="border-t py-16 bg-muted/30">
        <div className="container text-center">
          <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-8">
            Built with the best tools
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6 text-muted-foreground font-medium text-sm">
            {[
              "Next.js 15","FastAPI","PostgreSQL","Prisma","Ollama Local",
              "Llama 3.2","All-MiniLM","Redis","Docker","Turborepo",
            ].map((tech) => (
              <span
                key={tech}
                className="px-3 py-1 rounded-full border bg-background"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-6 hover:shadow-md transition-shadow">
      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <h3 className="font-semibold text-lg mb-2">{title}</h3>
      <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
    </div>
  );
}

const FEATURES = [
  {
    icon: Brain,
    title: "Ollama Local AI",
    description:
      "Powered 100% locally by Ollama with Llama 3.2 and All-MiniLM embeddings. Zero external API costs or rate limits.",
  },
  {
    icon: Shield,
    title: "Auth & RBAC",
    description:
      "Full authentication with Google, GitHub, and email. Role-based access control with JWT sessions.",
  },
  {
    icon: Zap,
    title: "Real-time Streaming",
    description:
      "Instant token-by-token streaming, response caching, low latency, and full privacy on your machine.",
  },
  {
    icon: Bot,
    title: "AI Agents",
    description:
      "ReAct agent framework with tool calling, memory, multi-agent orchestration, and workflow execution.",
  },
  {
    icon: Code2,
    title: "RAG Pipeline",
    description:
      "Upload PDFs, CSVs, and docs. Automatic chunking, embedding, and semantic search via pgvector.",
  },
  {
    icon: Sparkles,
    title: "SaaS Dashboard",
    description:
      "Admin dashboard with user analytics, revenue metrics, AI usage tracking, and error monitoring.",
  },
];
