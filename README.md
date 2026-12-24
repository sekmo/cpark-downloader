# CPark Downloader

Small web app to get the PDF files of a Canon Creative Park papercraft model, because the site now pushes the Canon PRINT app (and a Canon printer) for downloads.

Paste a Creative Park link such as `https://creativepark.canon/en/contents/CNT-0029204/index.html`, pick the files you want and download them directly as `.pdf`. The app is protected by a single password.

Live app: https://cpark-downloader.vercel.app

## Background

- Canon Creative Park used to serve PDFs from plain URLs like `https://creativepark.canon/downloads/contents/CNT-XXXXXXX/CNT-XXXXXXX-01.pdf`. Those now return 404 (they stopped working around late October 2025).
- The current flow goes through Canon's content API, which hands out short lived signed CloudFront URLs. Each signed URL points to a `.cpweb` file, but the bytes are a normal PDF (`content-type: application/pdf`).
- The endpoint and API key below were reverse engineered from the Canon PRINT app by a Reddit user (`nayeet`, r/papercraft) and shared as a bookmarklet. This app does the same thing on a server, plus a password gate and proper `.pdf` file names.

### The Canon endpoint

```
POST https://creativepark.canon/api/v1/content
Content-Type: application/json
x-api-key: GRjzhvC0X642q42TO2htj5zS2uXGOnwW7gW1lkuV

{ "contentsId": "CNT-0029204", "fileId": "CNT-0029204-01" }
```

Success response:

```json
{ "data": { "signedurl": "https://creativepark.canon/CNT-0029204/CNT-0029204-01.cpweb?...&Signature=...&Expires=..." } }
```

When the file does not exist the response is an error:

```json
{ "errors": [{ "message": "CPW_ERR_0002" }] }
```

Model files are numbered `-01`, `-02`, ... (instructions and templates). The app asks for `-01` through `-10` and stops at the first error, same as the original bookmarklet.

The API key is the public key embedded in the Canon PRINT app, not a user secret. If Canon rotates it, update `CP_API_KEY` in `src/lib/creativepark.ts`.

## How the app works

### Architecture

```mermaid
flowchart LR
  subgraph Browser
    Page["Page (server rendered)"]
    UI["Downloader / LoginForm (client)"]
  end

  subgraph Vercel["Next.js on Vercel"]
    Auth["POST /api/auth"]
    Resolve["POST /api/resolve"]
    Download["GET /api/download"]
    Lib["src/lib (auth, session, creativepark)"]
  end

  subgraph Canon["Canon"]
    CPPage["creativepark.canon page (HTML meta contentsId)"]
    API["POST /api/v1/content"]
    CDN["Signed CloudFront URL (.cpweb, PDF bytes)"]
  end

  UI -->|password| Auth
  Auth --> Lib
  UI -->|Creative Park URL| Resolve
  Resolve --> Lib
  Lib -->|"only if URL has no ID"| CPPage
  Lib -->|IP: fileId 01..10| API
  API -->|signed URL| Lib
  UI -->|"download id=CNT-XXXX-NN"| Download
  Download --> Lib
  Download -->|stream| CDN
  CDN -->|"application/pdf"| Browser
```

### Resolving a link

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as /api/resolve
  participant C as creativepark.canon

  B->>R: POST { url }
  R->>R: check auth cookie
  alt URL contains CNT-XXXXXXX
    R->>R: parse ID from path
  else URL is a Creative Park page without ID
    R->>C: GET page
    C-->>R: HTML with meta name="contentsId"
  end
  loop i = 1..10
    R->>C: POST /api/v1/content { contentsId, fileId: ID-i }
    alt file exists
      C-->>R: { data: { signedurl } }
    else error (CPW_ERR_0002)
      C-->>R: { errors: [...] }
      Note over R: stop loop
    end
  end
  R-->>B: { contentsId, files: [{ fileId, name }] }
```

The response only carries file IDs (`CNT-0029204-01`), not signed URLs, so the client never sees Canon's signed links. A bare ID (`CNT-0029204`) is also accepted as input.

### Downloading a file

Signed URLs have no CORS headers, and they name the file `.cpweb`. The browser therefore cannot fetch them directly or rename them. The app proxies each download through its own route:

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as /api/download
  participant C as Canon API
  participant F as CloudFront (signed URL)

  B->>D: GET /api/download?id=CNT-0029204-02
  D->>D: check auth cookie and id pattern
  D->>C: POST /api/v1/content (fresh signed URL)
  C-->>D: signedurl
  D->>F: GET signedurl
  F-->>D: 200 application/pdf (stream)
  D-->>B: stream + Content-Disposition attachment; filename="CNT-0029204-02.pdf"
```

Notes:

- A fresh signed URL is requested for every download, so expired links are never an issue.
- The body is streamed, not buffered. Vercel serverless responses are capped at 4.5 MB when buffered; some Creative Park files are larger than 15 MB, so streaming is required.
- The `id` query parameter must match `^CNT-\d{7}-\d{2}$`, so the route cannot be used as an open proxy.
- On the client, selected files are downloaded one after another with a 400 ms gap so Safari does not drop the extra downloads.

### Password gate

One password lives in the Vercel environment variable `APP_PASSWORD`. There is no user database and no session store.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as POST /api/auth
  participant P as Server page and API routes

  B->>A: { password }
  A->>A: timingSafeEqual(password, APP_PASSWORD)
  alt matches
    A-->>B: Set-Cookie cpark_auth=expiresAt.HMAC(expiresAt, APP_PASSWORD), HttpOnly, Secure, SameSite=Lax, 30 days
  else wrong
    A-->>B: 401
  end
  B->>P: request with cookie
  P->>P: verify HMAC and expiry
  P-->>B: page or API data (or 401 / login form)
```

- The cookie value is `expiresAt.signature`, where the signature is `HMAC-SHA256(expiresAt, APP_PASSWORD)` in base64url. Verification recomputes the HMAC with the current password and checks the expiry. No server state is needed.
- Because the password is the signing key, changing `APP_PASSWORD` logs out every browser.
- Before login the page shows only the title "CPark Downloader", the password field and the Enter button. The downloader is rendered only when the cookie is valid.
- All three API routes check the cookie themselves; the page check alone is not enough.
- `HttpOnly` keeps the cookie away from page JavaScript, `Secure` means HTTPS only, `SameSite=Lax` blocks most cross-site sending.
- There is no logout button. To log out, clear the cookie for the site, or change the password and redeploy.

## Project structure

```
src/
  app/
    layout.tsx            page title "CPark Downloader"
    page.tsx              server component: login form or downloader based on cookie
    globals.css           small light/dark stylesheet
    api/
      auth/route.ts       POST login, sets cookie
      resolve/route.ts    POST link -> file list
      download/route.ts   GET streamed PDF
  components/
    LoginForm.tsx         password field (client)
    Downloader.tsx        URL input, file checkboxes, download button (client)
  lib/
    auth.ts               token signing, verification, password comparison
    session.ts            cookie check for the server side
    creativepark.ts       ID parsing, Canon API calls, file listing
    auth.test.ts          unit tests
    creativepark.test.ts  unit tests
```

## Local development

```sh
npm install
echo 'APP_PASSWORD=<your password>' > .env.local
npm run dev
```

Open http://localhost:3000 and log in with the password from `.env.local`.

Checks:

```sh
npm test          # vitest unit tests
npm run typecheck # tsc --noEmit
npm run build     # production build
```

The unit tests cover token creation and verification (wrong secret, tampered expiry, expired, malformed), password comparison, contents ID parsing from URLs and bare IDs, meta tag extraction, the Canon request shape, error and network handling, and the list-until-first-error loop.

## Deployment

```mermaid
flowchart LR
  Dev["Local commit"] -->|git push main| GH["github.com/sekmo/cpark-downloader"]
  GH -->|GitHub integration| Vercel["Vercel project cpark-downloader"]
  Vercel -->|production deploy| Prod["cpark-downloader.vercel.app"]
  Env["APP_PASSWORD (Production + Preview)"] --> Vercel
```

- Hosted on Vercel (account `sekmo`, project `cpark-downloader`), connected to the GitHub repo. Every push to `main` auto deploys to production; other branches get preview deployments.
- Required environment variable: `APP_PASSWORD`, set for Production and Preview.
- The local `.vercel/` and `.env.local` files are not committed.

Useful commands:

```sh
vercel env ls
vercel env rm APP_PASSWORD production --yes
printf '<new password>' | vercel env add APP_PASSWORD production
printf '<new password>' | vercel env add APP_PASSWORD preview
vercel --prod --yes
```

Changing the password needs a redeploy to take effect (pushing a commit, or `vercel --prod`).

## Known limitations

- The Canon API key is hardcoded. If Canon changes it, update `CP_API_KEY` and redeploy.
- Only `-01` to `-10` files per model are looked for.
- No logout button.
- The password gate is intentionally simple: one shared password, 30 day cookies, no rate limiting. Use a non-obvious password if the URL is public.
- Creative Park content and availability belong to Canon; files are streamed for personal printing.
