import type { Config } from 'release-it';

// Usage: `npm run release` creates a draft GitHub release to review and publish.
// The token is read from GITHUB_TOKEN, loaded from `.env` by dotenv.
const template = 'https://raw.githubusercontent.com/release-it/release-it/main/templates/keepachangelog.hbs';

export default {
  git: {
    commit: true,
    tag: true,
    push: true,
    commitMessage: 'chore(release): ${version}',
    tagName: 'v${version}',
    requireCleanWorkingDir: true,
    requireBranch: 'main',
    requireUpstream: true,
    pushArgs: ['--follow-tags'],
    pushRepo: 'origin',
    tagArgs: ['-s'],
  },
  github: {
    release: true,
    draft: true,
    releaseNotes: `npx auto-changelog --commit-limit false --stdout --unreleased-only -v \${version} --template ${template}`,
  },
  npm: {
    publish: false,
  },
  hooks: {
    'before:init': 'npm run check',
    'after:bump': `npx auto-changelog -p --commit-limit false -u --template ${template}`,
  },
} satisfies Config;
