export const CP_API = "https://creativepark.canon/api/v1/content";
export const CP_API_KEY = "GRjzhvC0X642q42TO2htj5zS2uXGOnwW7gW1lkuV";
export const FILE_ID_PATTERN = /^CNT-\d{7}-\d{2}$/;
export const MAX_FILES = 10;

const CONTENTS_ID_PATTERN = /CNT-\d{7}/i;
const PAGE_META_PATTERNS = [
  /<meta[^>]+name=["']contentsId["'][^>]*content=["'](CNT-\d{7})["']/i,
  /<meta[^>]+content=["'](CNT-\d{7})["'][^>]*name=["']contentsId["']/i,
];

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export type CreativeParkFile = {
  fileId: string;
  name: string;
};

function isCreativeParkHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "creativepark.canon" || host.endsWith(".creativepark.canon");
}

export function parseContentsId(input: string): string | null {
  const trimmed = input.trim();
  const bare = /^CNT-\d{7}$/i.exec(trimmed);
  if (bare) return bare[0].toUpperCase();

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!isCreativeParkHost(url.hostname)) return null;

  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = url.pathname;
  }
  const match = CONTENTS_ID_PATTERN.exec(path);
  return match ? match[0].toUpperCase() : null;
}

export async function fetchContentsIdFromPage(url: URL, fetchImpl: FetchLike = fetch): Promise<string | null> {
  const res = await fetchImpl(url, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) return null;
  const html = await res.text();
  for (const pattern of PAGE_META_PATTERNS) {
    const match = pattern.exec(html);
    if (match) return match[1].toUpperCase();
  }
  return null;
}

export async function resolveContentsId(input: string, fetchImpl: FetchLike = fetch): Promise<string | null> {
  const fromInput = parseContentsId(input);
  if (fromInput) return fromInput;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!isCreativeParkHost(url.hostname)) return null;
  return fetchContentsIdFromPage(url, fetchImpl);
}

export async function getSignedUrl(
  contentsId: string,
  fileId: string,
  fetchImpl: FetchLike = fetch,
): Promise<string | null> {
  let res: Response;
  try {
    res = await fetchImpl(CP_API, {
      method: "POST",
      headers: {
        accept: "*/*",
        "content-type": "application/json",
        "x-api-key": CP_API_KEY,
      },
      body: JSON.stringify({ contentsId, fileId }),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { data?: { signedurl?: string } } | null;
  const signedUrl = body?.data?.signedurl;
  return typeof signedUrl === "string" && signedUrl ? signedUrl : null;
}

export async function listFiles(contentsId: string, fetchImpl: FetchLike = fetch): Promise<CreativeParkFile[]> {
  const files: CreativeParkFile[] = [];
  for (let index = 1; index <= MAX_FILES; index++) {
    const fileId = `${contentsId}-${String(index).padStart(2, "0")}`;
    const signedUrl = await getSignedUrl(contentsId, fileId, fetchImpl);
    if (!signedUrl) break;
    files.push({ fileId, name: `${fileId}.pdf` });
  }
  return files;
}
