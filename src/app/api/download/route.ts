import { NextResponse } from "next/server";
import { FILE_ID_PATTERN, getSignedUrl } from "@/lib/creativepark";
import { isAuthenticated } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const fileId = new URL(request.url).searchParams.get("id") ?? "";
  if (!FILE_ID_PATTERN.test(fileId)) {
    return new NextResponse("Invalid file id", { status: 400 });
  }
  const contentsId = fileId.slice(0, -3);
  const signedUrl = await getSignedUrl(contentsId, fileId);
  if (!signedUrl) {
    return new NextResponse("File not found", { status: 404 });
  }
  let upstream: Response;
  try {
    upstream = await fetch(signedUrl);
  } catch {
    return new NextResponse("Could not reach Creative Park", { status: 502 });
  }
  if (!upstream.ok || !upstream.body) {
    return new NextResponse("Download failed", { status: 502 });
  }
  return new NextResponse(upstream.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${fileId}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
