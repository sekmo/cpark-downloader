# CPark Downloader

Small web app to get the PDF files of a Canon Creative Park model, since the site now pushes the Canon PRINT app for downloads.

Paste a Creative Park link (for example `https://creativepark.canon/en/contents/CNT-0029204/index.html`), pick the files and download them as `.pdf`. The app is protected by a single password.

## How it works

- The page asks `POST /api/resolve` for the file list of a model. The server reads the `CNT-XXXXXXX` content ID from the link (or from the page's `contentsId` meta tag) and asks Canon's endpoint `https://creativepark.canon/api/v1/content` for files `-01`, `-02`, ... until the first error.
- `GET /api/download?id=CNT-XXXXXXX-NN` gets a fresh signed URL from Canon and streams the file back with a `.pdf` filename.
- Auth is a password stored in the `APP_PASSWORD` environment variable. A correct password sets an `HttpOnly` cookie valid for 30 days, signed with HMAC using the password itself. Changing `APP_PASSWORD` invalidates existing cookies.

## Development

```sh
npm install
echo 'APP_PASSWORD=<your password>' > .env.local
npm run dev
```

Tests and checks:

```sh
npm test
npm run typecheck
npm run build
```

## Deployment

Hosted on Vercel, project `cpark-downloader`, auto deployed from this GitHub repo on push to `main`.

Environment variable required in Vercel: `APP_PASSWORD` (Production and Preview).

```sh
vercel env add APP_PASSWORD production
```
