# Follow Diff

Compare your Instagram `following.json` with `followers_N.json` and see only the differences.
100% static: files are read in the browser and never uploaded.

## Get your export

Instagram → Accounts Center → Your information and permissions → Export your information →
Followers and following, format **JSON**, date range **All time**.

## Run

    npm install
    npm run dev
    npm test
    npm run lint      # ESLint, type-aware and strict
    npm run format    # Prettier + Tailwind class sorting
    npm run check     # everything CI runs
    npm run build   # static site in dist/

## Release

Put a `GITHUB_TOKEN` in `.env` (see `.env.example`), then:

    npm run release

It bumps the version, updates `CHANGELOG.md`, signs the tag and drafts a GitHub release to publish.

## Deploy to GitHub Pages

Push to `main`, then set Settings → Pages → Source to **GitHub Actions**.

## Profile pictures

The export contains none and Instagram offers no public API for them.
Each avatar is Instagram's own profile embed, cropped to the picture and loaded only when visible.
This contacts instagram.com, and the **Load from Instagram** switch turns off all of it, previews included.
If Instagram changes the embed layout, adjust `EMBED` in `src/avatar.ts`.

Never commit your export files.
