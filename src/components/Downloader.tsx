"use client";

import { useState } from "react";

type FileItem = {
  fileId: string;
  name: string;
};

export default function Downloader() {
  const [url, setUrl] = useState("");
  const [contentsId, setContentsId] = useState("");
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [downloading, setDownloading] = useState(false);

  async function handleFind(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setFiles([]);
    setSelected(new Set());
    setContentsId("");
    try {
      const response = await fetch("/api/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        contentsId?: string;
        files?: FileItem[];
        error?: string;
      };
      if (!response.ok || !data.files) {
        setError(data.error ?? "Something went wrong.");
        return;
      }
      setContentsId(data.contentsId ?? "");
      setFiles(data.files);
      setSelected(new Set(data.files.map((file) => file.fileId)));
    } catch {
      setError("Could not reach the server.");
    } finally {
      setPending(false);
    }
  }

  function toggle(fileId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(fileId)) {
        next.delete(fileId);
      } else {
        next.add(fileId);
      }
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === files.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(files.map((file) => file.fileId)));
    }
  }

  async function handleDownload() {
    const chosen = files.filter((file) => selected.has(file.fileId));
    if (chosen.length === 0) return;
    setDownloading(true);
    for (const file of chosen) {
      const anchor = document.createElement("a");
      anchor.href = `/api/download?id=${encodeURIComponent(file.fileId)}`;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    setDownloading(false);
  }

  const allSelected = files.length > 0 && selected.size === files.length;

  return (
    <section className="downloader">
      <form className="find" onSubmit={handleFind}>
        <input
          type="text"
          inputMode="url"
          placeholder="https://creativepark.canon/en/contents/CNT-0029204/index.html"
          autoFocus
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <button type="submit" disabled={pending || !url.trim()}>
          {pending ? "Searching..." : "Find files"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {files.length > 0 && (
        <>
          <p className="summary">
            {contentsId}: {files.length} file{files.length === 1 ? "" : "s"}
          </p>
          <ul className="files">
            {files.map((file) => (
              <li key={file.fileId}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected.has(file.fileId)}
                    onChange={() => toggle(file.fileId)}
                  />
                  <span>{file.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button type="button" className="link" onClick={toggleAll}>
              {allSelected ? "Deselect all" : "Select all"}
            </button>
            <button type="button" onClick={handleDownload} disabled={downloading || selected.size === 0}>
              {downloading
                ? "Downloading..."
                : `Download ${selected.size} file${selected.size === 1 ? "" : "s"}`}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
