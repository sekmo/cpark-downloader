import { describe, expect, it } from "vitest";
import {
  type FetchLike,
  fetchContentsIdFromPage,
  getSignedUrl,
  listFiles,
  parseContentsId,
  resolveContentsId,
} from "./creativepark";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("parseContentsId", () => {
  it("reads the ID from a Creative Park URL", () => {
    expect(parseContentsId("https://creativepark.canon/en/contents/CNT-0029204/index.html")).toBe(
      "CNT-0029204",
    );
  });

  it("accepts a bare ID in any case", () => {
    expect(parseContentsId("  cnt-0029204 ")).toBe("CNT-0029204");
  });

  it("rejects other hosts and junk", () => {
    expect(parseContentsId("https://example.com/CNT-0029204")).toBeNull();
    expect(parseContentsId("hello")).toBeNull();
    expect(parseContentsId("")).toBeNull();
  });
});

describe("fetchContentsIdFromPage", () => {
  it("reads the contentsId meta tag in either attribute order", async () => {
    const htmlA = '<html><head><meta name="contentsId" content="CNT-0029204"></head></html>';
    const htmlB = '<html><head><meta content="CNT-0029204" name="contentsId"/></head></html>';
    for (const html of [htmlA, htmlB]) {
      const fakeFetch: FetchLike = async () => new Response(html, { status: 200 });
      const id = await fetchContentsIdFromPage(new URL("https://creativepark.canon/x"), fakeFetch);
      expect(id).toBe("CNT-0029204");
    }
  });

  it("returns null when the page has no meta tag", async () => {
    const fakeFetch: FetchLike = async () => new Response("<html></html>", { status: 200 });
    expect(await fetchContentsIdFromPage(new URL("https://creativepark.canon/x"), fakeFetch)).toBeNull();
  });

  it("falls back to the page when the URL has no ID", async () => {
    const html = '<meta name="contentsId" content="CNT-0029204">';
    const fakeFetch: FetchLike = async () => new Response(html, { status: 200 });
    const id = await resolveContentsId("https://creativepark.canon/some/share/link", fakeFetch);
    expect(id).toBe("CNT-0029204");
  });
});

describe("getSignedUrl", () => {
  it("sends the expected request and returns the signed URL", async () => {
    let captured: { url: string; init?: RequestInit } | undefined;
    const fakeFetch: FetchLike = async (url, init) => {
      captured = { url: String(url), init };
      return jsonResponse({ data: { signedurl: "https://creativepark.canon/signed" } });
    };
    const url = await getSignedUrl("CNT-0029204", "CNT-0029204-01", fakeFetch);
    expect(url).toBe("https://creativepark.canon/signed");
    expect(captured?.url).toBe("https://creativepark.canon/api/v1/content");
    expect(captured?.init?.method).toBe("POST");
    expect((captured?.init?.headers as Record<string, string>)["x-api-key"]).toBeTruthy();
    expect(JSON.parse(String(captured?.init?.body))).toEqual({
      contentsId: "CNT-0029204",
      fileId: "CNT-0029204-01",
    });
  });

  it("returns null on error responses and network failures", async () => {
    const errorFetch: FetchLike = async () =>
      jsonResponse({ errors: [{ message: "CPW_ERR_0002" }] }, 400);
    expect(await getSignedUrl("CNT-0029204", "CNT-0029204-03", errorFetch)).toBeNull();

    const throwingFetch: FetchLike = async () => {
      throw new Error("offline");
    };
    expect(await getSignedUrl("CNT-0029204", "CNT-0029204-01", throwingFetch)).toBeNull();
  });
});

describe("listFiles", () => {
  it("lists files until the first error", async () => {
    const available = new Set(["CNT-0029204-01", "CNT-0029204-02"]);
    const fakeFetch: FetchLike = async (_url, init) => {
      const { fileId } = JSON.parse(String(init?.body)) as { fileId: string };
      if (available.has(fileId)) {
        return jsonResponse({ data: { signedurl: `https://creativepark.canon/${fileId}` } });
      }
      return jsonResponse({ errors: [{ message: "CPW_ERR_0002" }] }, 400);
    };
    const files = await listFiles("CNT-0029204", fakeFetch);
    expect(files).toEqual([
      { fileId: "CNT-0029204-01", name: "CNT-0029204-01.pdf" },
      { fileId: "CNT-0029204-02", name: "CNT-0029204-02.pdf" },
    ]);
  });

  it("returns an empty list when nothing is found", async () => {
    const fakeFetch: FetchLike = async () => jsonResponse({ errors: [] }, 400);
    expect(await listFiles("CNT-9999999", fakeFetch)).toEqual([]);
  });
});
