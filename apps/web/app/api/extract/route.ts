import { NextRequest, NextResponse } from "next/server";
import { extractText } from "@/lib/kb";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await extractText(file.name || "document", buffer);

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("Text extraction failed:", err);
    return NextResponse.json(
      { error: err.message || "Extraction failed", text: "" },
      { status: 500 }
    );
  }
}
