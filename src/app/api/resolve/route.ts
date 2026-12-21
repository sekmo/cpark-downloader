import { NextResponse } from "next/server";
import { listFiles, resolveContentsId } from "@/lib/creativepark";
import { isAuthenticated } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const input = typeof body?.url === "string" ? body.url.trim() : "";
  if (!input) {
    return NextResponse.json({ error: "Paste a Creative Park link first." }, { status: 400 });
  }
  const contentsId = await resolveContentsId(input);
  if (!contentsId) {
    return NextResponse.json(
      { error: "Could not find a Creative Park content ID in that link." },
      { status: 400 },
    );
  }
  const files = await listFiles(contentsId);
  if (files.length === 0) {
    return NextResponse.json({ error: `No files found for ${contentsId}.` }, { status: 404 });
  }
  return NextResponse.json({ contentsId, files });
}
