import type { Hono } from "hono"
import type postgres from "postgres"
import type { Logger } from "@spy4x/platform/universal/logger"
import { createRedisRateLimitStore } from "@spy4x/server/kv"
import type { APIContext } from "../_types.ts"
import { createPublicReadRateLimit } from "../middlewares/public-read-rate-limit.ts"
import { createPublicBlogReads, createPublicBlogRoute } from "./blog.ts"
import { createBlogCommentsRoute } from "./blog-comments.ts"
import { createBlogCommentRateLimit } from "../middlewares/blog-comment-rate-limit.ts"
import { PostgresBlogComments } from "@server/blog/postgres-comments.ts"
import { createPublicContactLinksRead, createPublicContactLinksRoute } from "./contact-links.ts"
import { createPublicTestimonialsRoute } from "./testimonials.ts"
import { createPublicBillingOffersRead, createPublicBillingOffersRoute } from "./billing-offers.ts"
import type { AppDbBase } from "../services/db-base.ts"

/** Dependencies for the public website read routes mounted at the API root. */
export interface PublicReadRoutesOptions {
  sql: postgres.Sql
  kv: Parameters<typeof createRedisRateLimitStore>[0]
  db: AppDbBase
  readFile: Parameters<typeof createPublicBlogReads>[1]
  logger: Logger
  log: (...args: unknown[]) => void
  auth: Parameters<typeof createBlogCommentsRoute>[0]["auth"]
  mutationGuards: Parameters<typeof createBlogCommentsRoute>[0]["mutationGuards"]
  founding: Parameters<typeof createPublicBillingOffersRead>[0]
}

/** Mounts the public blog, comments, contact links, testimonials and billing offer routes. */
export function mountPublicReadRoutes(
  app: Hono<APIContext>,
  { sql, kv, db, readFile, logger, log, auth, mutationGuards, founding }: PublicReadRoutesOptions,
) {
  // Public reads share one budget per client IP.
  const publicReadLimit = createPublicReadRateLimit({
    store: (keyPrefix) => createRedisRateLimitStore(kv, { keyPrefix }),
    onStoreError: (error) =>
      log("error: public read rate limit store failed and was let pass", error),
    onStoreRecovered: (outageMs, letThrough) =>
      log("public read rate limit store recovered", { outageMs, letThrough }),
  })
  // The public website reads the blog's live posts; drafts and scheduled posts are never answered.
  app.route(
    "/blog",
    createPublicBlogRoute(createPublicBlogReads(sql, readFile, logger), publicReadLimit),
  )
  // A signed-in person writes a comment; it waits for an operator before anyone reads it.
  app.route(
    "/blog/posts/:slug/comments",
    createBlogCommentsRoute({
      auth,
      mutationGuards,
      limit: createBlogCommentRateLimit({
        store: (keyPrefix) => createRedisRateLimitStore(kv, { keyPrefix }),
      }),
      create: (slug, userId, body) => new PostgresBlogComments(sql).create(slug, userId, body),
    }),
  )
  // The public website names the contact links in its footer and its structured data.
  app.route(
    "/contact-links",
    createPublicContactLinksRoute(createPublicContactLinksRead(sql), publicReadLimit),
  )
  app.route(
    "/testimonials",
    createPublicTestimonialsRoute(() => db.feedback.publicTestimonials(), publicReadLimit, {
      picture: (pictureId) => db.pictures.any(pictureId),
      readFile,
    }),
  )
  // The public website shows how many places each founding rate has left.
  app.route(
    "/billing/offers",
    createPublicBillingOffersRoute(createPublicBillingOffersRead(founding), publicReadLimit),
  )
  return publicReadLimit
}
