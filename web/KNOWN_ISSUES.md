# Known Issues

## Local `npm run build` fails with Chinese path characters

**Symptom**: `TurbopackInternalError: start byte index N is not a char boundary; it is inside '副' (...)`

**Root cause**: Next.js 16 / Turbopack has a bug where it slices internal asset path strings byte-wise instead of char-wise. When the project lives under a path with non-ASCII characters (like `AI副业`), it crashes.

**Workarounds** (pick one):
1. **Move the project to an ASCII path** for local builds, e.g. `~/code/ai-resume`
2. **Don't run `npm run build` locally** — `npm run dev` works fine, and Vercel/Railway containers have ASCII paths so production builds succeed
3. **Wait for upstream fix**: track https://github.com/vercel/next.js/issues for `turbopack` + `non-ascii path`

**Impact**: zero impact on production (Vercel deployment works). Only affects local developers who want to test prod build.

---

## `EBADENGINE` warnings for `eslint-visitor-keys@5.0.1`

**Symptom**: `npm install` warns about Node engine compatibility.

**Root cause**: Some sub-dep declares `node: ^20.19.0 || ^22.13.0 || >=24` and the project is on Node 23.

**Impact**: warning only, no functional issue. Bumps when Node 24 LTS releases.
