# Limit Lab: AP Calculus AB Units 1–6

A standalone, static study site with 72 original lessons, 148 worked examples, 432 practice items, a 24-question mixed exam, and a one-page formula sheet. This is not an official College Board site or a complete eight-unit course. See [CONTENT.md](CONTENT.md) for the curriculum map and accuracy checklist.

## Run locally

Use Node.js 22 or newer:

```sh
cd calculus-study
npm ci
npm run build
npm run preview
```

Open `http://localhost:4173`. Set `PORT` if needed. The preview intentionally disallows indexing. Lessons, navigation, the print sheet, and native reasoning panels work without JavaScript. Interactive checking and automated exam scoring need JavaScript. Math is rendered at build time by KaTeX into native MathML; no equation renderer, math web fonts, or CDN scripts are downloaded at runtime. Current Chrome, Firefox, and Safari support native MathML.

## Cosmic math page

Cosmic’s Worker build runs `npm ci --prefix calculus-study` and `npm run build --prefix calculus-study -- --cosmic`. The latter writes the static course to `../limit-lab/`, which is served at `/limit-lab/`. No Limit Lab source or standalone site metadata is published with Cosmic. The Study Studio still handles Cosmic Entry and account requests; study answers and exam attempts stay in this browser.

## Publish on a separate custom domain

1. Create an independent **static-site project** with `calculus-study` as its project root. Do not attach it to the existing Cosmic deploy, domain, cookies, or routing. The Cosmic deploy excludes this source folder; it only publishes the separate `/limit-lab/` build output.
2. Use Node 22+ and build with `npm ci && npm run build -- --production`. Set `SITE_URL` to the final HTTPS custom origin (no path); the production flag rejects preview origins and `workers.dev`/`pages.dev` targets. Publish **only `dist/`**. This output needs no functions or database. Keep the provider-issued URL private, or use the provider's domain settings to disable it if supported.
3. Add the custom domain in the host's dashboard and set the DNS records it supplies. Enable HTTPS and directory indexes (`/units/3/implicit-differentiation/` serves that directory's `index.html`). Serve HTML with gzip or Brotli, `.mjs` as JavaScript and XML as XML. Preserve the policies in `dist/_headers` or translate them into the host's header syntax.
4. Verify the clean routes, `robots.txt`, `sitemap.xml`, canonical links, certificate, print sheet, and practice in a fresh browser. Run mobile Lighthouse on the real origin before announcing it. Submit the final sitemap to your search console if desired. Do not set `SITE_URL` to a preview address to get an indexable score.

`serve.mjs` is a preview server, not the recommended production host. No domain was supplied/configured with this checkout.

## Privacy and assessment

No accounts, network sync, third-party requests, tracking, or cookies. Last answers, checks, and the current exam attempt are stored in this browser on this origin. Storage denial does not stop practice; it disables persistence. To erase saved answers, clear this site's local data in browser settings. The exam is for self-study: its answers are part of the static page, not protected for proctoring. The score is raw points and skill feedback, not an AP score prediction. Timed and untimed modes use the same problems.

## Authoring and checks

- `content/unit*.mjs`: `lesson(title, objective, notes, mistakes, make, skill)`. Use original wording and `t`-tagged strings for inline `$…$` TeX. Each generator supplies two worked variants and six practice variants; use `content/examples.mjs` to add a different worked example. Reserve separate variants for the exam. Use `n` for numeric items (`r` reduces fractions) and `c` for choices with a distinct named misconception for each incorrect response.
- `content/course.mjs`: official unit titles, short display labels, stable lesson paths, and exam selection. Skill labels are site scoring buckets, not wording from the framework. Don't rename an established slug casually: bookmarks, canonicals, and saved progress depend on it.
- `content/formulas.mjs`: double-check the conditions and test Letter and A4 whenever it changes. Keep answers and reasoning visible in the no-script reading experience.
- `npm test`: routes, generator structure, answer grammar and scoring, HTML counts, strict KaTeX rendering, SEO metadata, asset isolation, and transfer budget.
- `CHROME_PATH=/path/to/chromium npm run test:browser`: from a second terminal with the preview running; override `TEST_URL` if needed. Tests include keyboard checking, persistence, exam expiry, one-page printing, graphs/tables, and automated WCAG 2.1 A/AA checks on representative templates. Automated checks are not a substitute for a manual screen-reader audit.

For mobile Lighthouse, build production mode with the real domain or a reserved test origin on an isolated local server. Audit `/`, a unit, both an algebraic lesson and a graph lesson, `/formulas/`, and `/exam/`. Preview SEO is intentionally lower because of `noindex` and `Disallow: /`.

### Local release verification

Lighthouse mobile 13.8 scored **100 / 100 / 100 / 100** (Performance / Accessibility / Best Practices / SEO) on all six sampled routes in a local production-mode build: course, Unit 3, implicit differentiation, graph limits, formula sheet, and exam. The largest of all 72 lesson builds was **11,386 bytes** of gzip response bodies including its scripts, CSS and icon. Lighthouse observed **12,737–13,844 bytes** including transfer overhead on the two sampled lessons. The browser suite also opened every lesson at 320 CSS pixels with its reasoning panels expanded. Verify the production host separately, since compression, routing headers, latency and indexing behavior depend on host settings.
