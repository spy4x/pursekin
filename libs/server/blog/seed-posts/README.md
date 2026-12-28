# Pursekin's blog posts

Every post of pursekin.com's blog is a Markdown file here, and a deploy publishes it. The worker
loads the files at every start when `BLOG_POST_FILES=true`, which only pursekin.com's own env file
sets, so nobody who hosts Pursekin themselves gets these posts. The demo (`DEMO_MODE=true`) and
`deno task db:seed` load them too (`libs/server/blog/seed-posts.ts`).

`.seed/skip` keeps Seed's own posts, covers and cards out of a sync. `seed-posts.test.ts` lists
Pursekin's post files (`PURSEKIN_POSTS`) and fails on any other, so a new post adds its name there.
The Lighthouse run measures fixture posts of its own
(`apps/mpa/lighthouse/posts/`); their cover is `covers/admin-panel-for-every-feature.svg`, and the
one-pixel WebP beside it serves the covers route's test.

To take a post down, delete its file and deploy, then delete the post in the admin app. A post
deleted only there comes back at the next start.

One Markdown file per post and language, named `<slug>.md`. The file is the source: a load
updates the post to match its file, and an edit made in the admin app to one of these posts is
overwritten at the next start. A post whose file is deleted stays in the database.

```markdown
---
slug: welcome-to-the-seed-blog # the address, /blog/<slug>; the file is named <slug>.md
language: en # en, ru, es, de, pt-BR, ar, fr, ja or zh-CN
translationOf: null # optional: the slug of the post this one translates, in another language
title: Welcome to the Seed blog # up to 200 characters
seoTitle: null # optional: the title search results show, up to 70 characters
description: What this blog is for. # up to 300 characters; search results show about 155
tldr: # the "In short" points: 2 to 4, of up to 200 characters each
  - Seed is a free, MIT-licensed starter for a SaaS.
  - Subscribe to get each new post by email.
topic: Seed # optional, up to 50 characters
intro: "I'm starting a blog for Seed." # 2 or 3 sentences that open the email and the Dev.to copy
relatedFeature: null # optional: a feature page's slug, such as realtime for /features/realtime
cover: covers/welcome-to-the-seed-blog.svg # the original's cover; a translation leaves it out
coverAlt: "A violet seedling in a pot." # what the cover shows, in the post's own language
author: Anton Shubin # the name shown on the post
authorUrl: https://antonshubin.com/about # optional: the https:// page the author's name links to
publishAt: 2026-11-01T09:00:00Z # in the past: published with this date; in the future: scheduled
newsletter: false # optional, default false: true emails the post to subscribers, once
devto: false # optional, default false: true copies an original to Dev.to, once
---

The body, in Markdown.
```

`newsletter: true` emails the post when it goes live, once ever, through the `blog.publish` job. A
post with `newsletter: false` is marked as already mailed, so turning it on later sends nothing.

`devto: true` copies the post to Dev.to once it is live, when the server has `DEVTO_API_KEY`
([docs/blog.md](../../../../docs/blog.md#the-devto-cross-post)); a translation is never copied.

Every original has a cover in `covers/`: `<name>.svg`, drawn at 1600×900. A WebP cover in three
widths (`<name>.webp`, `<name>-960.webp` and `<name>-640.webp`) still works.

Every original also has a link-preview card, `og/<slug>.jpg`, drawn by `deno task og:blog` in
`apps/mpa`. Run it again when a title, a cover or the length of a post changes.

A body can hold an interactive figure, a tag such as `<CostCalculator members={4} />` on a line
of its own ([docs/blog.md](../../../../docs/blog.md#interactive-figures)).

`deno task test` checks every file here (`seed-posts.test.ts`): a broken file fails the check.
