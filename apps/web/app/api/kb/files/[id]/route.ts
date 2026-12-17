import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@ai-saas/database";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const file = await prisma.file.findUnique({ where: { id } });

  if (!file || file.userId !== session.user.id) {
    return NextResponse.json({ message: "File not found" }, { status: 404 });
  }

  // Cascades to chunks via onDelete: Cascade
  await prisma.file.delete({ where: { id } });

  return new NextResponse(null, { status: 204 });
}
