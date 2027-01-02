# Upgrade Pursekin

> Also on the website: [pursekin.com/docs/upgrade](https://pursekin.com/docs/upgrade).

Move a self-hosted Pursekin to a newer release, keeping the household's records. Run every command
on your computer, in the repository you deployed from, unless it says the server.

**You need** a server set up as [Self-host Pursekin](self-host.md) says, with
[backups](backups.md) on.

## Upgrade

1. Read what changed since your release, at
   [pursekin.com/changelog](https://pursekin.com/changelog).
2. Back up now, on the server, in Pursekin's folder, and wait for the line `Backup done.`:

   ```sh
   deno task compose run --rm backup once
   ```

3. Fetch the releases and check out the new one. `git tag --sort=-v:refname` lists them, newest
   first:

   ```sh
   git fetch --tags
   git switch --detach v0.2.0
   ```

4. Compare your env file with the example, and add any variable the new release needs:

   ```sh
   git diff v0.1.0 v0.2.0 -- infra/envs/.env.example
   ```

   Keep the variables the new example no longer has: the old release needs them if you go back.

5. Mark your env file as checked, then deploy:

   ```sh
   touch infra/envs/.env.prod
   deno task deploy
   ```

   Without the `touch`, the deploy can stop and say that `.env.prod.age` is newer. That file holds
   the settings of pursekin.com, and you need neither the file nor its key.

   If you back up with a tool of your own, a deploy that brings a database migration stops until you
   confirm that you have a fresh backup.
   [Using your own backup tool](../backups.md#using-your-own-backup-tool) says how.

   Coming from v0.2.0 or older, the deploy stops with `Refusing to start` and names a Postgres 18
   database. The old release keeps running. On the server, in Pursekin's folder, run
   `deno task db:upgrade`, which moves the data to Postgres 19 and starts the new release
   ([what it does](../postgres-upgrade.md)).

6. Check that Pursekin answers. It must print `"status":"ok"` and `200`:

   ```sh
   curl -sS -w '\n%{http_code}\n' https://money.example.com/api/health
   ```

   For up to a minute after the deploy it can answer `404 page not found`, until the new API passes
   its health check; try again.

Use your own release tags in place of `v0.1.0` and `v0.2.0`.

## What the deploy does to your data

Every deploy applies the new release's database migrations before the API and the worker start. A
failed migration fails the deploy, and the new release's API and worker do not start. On the
server, `deno task compose logs migrate` shows what it did.

The deploy also refuses an env file in which a secret is empty or still the example's value, and
names each one.

Upgrading with unchanged `AI_PROVIDER` and `AI_BASE_URL` keeps AI on for households that already
had it on; changing `AI_PROVIDER` or the origin of `AI_BASE_URL` pauses AI until an admin or owner
turns it back on.

## When something goes wrong

When you deploy v0.3.1 or newer and it stops before it prints `Switching to the new files`, the
server still runs the old release and nothing needs undoing.

v0.3.0 and older never print that line. They replace the server's files first, so after a failed
deploy the server already holds the new release.

If the new release fails after its files are in place, read `deno task compose logs migrate` on the
server first. When you cannot fix it, go back.

## Go back to the old release

The old release cannot run on a database the new one has migrated, so your backup from before the
upgrade has to go back first. **Everything written since that backup is lost.**

If the upgrade also moved your data to a newer Postgres, follow
[the other way back](#go-back-after-a-postgres-upgrade) instead.

1. On the server, in Pursekin's folder, follow [Restore](../restore.md#restore), steps 1 to 5. In
   step 4, choose the newest backup made before the deploy. Later ones can already hold the new
   release's migrations. For a copy your own tool made, follow
   [its steps](../restore.md#from-a-copy-made-by-another-tool) 1 to 3 instead.
2. Stop there, and do not go on to the `migrate` command in Restore. The server still holds the new
   release's files, so `compose run --rm migrate` or `compose up` would migrate the restored
   database again. Only restart the cache:

   ```sh
   deno task compose restart kv
   ```

3. Block people again before the app starts. Anyone you blocked, or gave a lower role, after the
   backup has their access back.
   [What a restore undoes](../restore.md#what-a-restore-undoes) shows how to find them and the
   command to run.
4. If the server sent newsletters or digests since the backup, follow
   [Reconcile mail](../restore.md#reconcile-mail) now. The next step starts the worker, which sends
   mail.
5. On your computer, check out the old release and see what its env file needs:

   ```sh
   git switch --detach v0.1.0
   git diff v0.2.0 v0.1.0 -- infra/envs/.env.example
   ```

   Put back any variable you removed for the upgrade. Then deploy, which starts the old release on
   the restored database:

   ```sh
   touch infra/envs/.env.prod
   deno task deploy
   ```

   If you use Stripe, run `deno task compose stop worker` on the server at once, then follow
   [Recover payments](../restore.md#recover-payments) before you start the worker again. Do this
   only after the deploy: before it, the server still holds the new release, which would change the
   restored database again.

6. Check that Pursekin answers, as in step 6 of the upgrade. Sign in, since a restore signs everyone
   out, and look at your latest transactions. When all is right, delete the database that Restore
   set aside, `<db>_before_restore`.

## Go back after a Postgres upgrade

This is for an upgrade in which you ran `deno task db:upgrade`, such as v0.2.0 to v0.3.0. Restore no
backup: the old Postgres still has its own copy of your data, from the moment of `db:upgrade`.
**Everything written since then is lost.**

1. On the server, in Pursekin's folder, check that `.volumes/postgres18` still exists. Without it
   the old release starts with an empty database, so stop here if it is gone.
2. Note every change to access since the upgrade: people blocked, given a lower role or removed from
   a household, changed passwords, and devices signed out. The old copy knows none of it, so those
   people and devices can get in again as soon as the old release starts.
3. Stop the app. If the old release is v0.2.0 or older, also delete `package.json`. Those releases
   do not use it, and with it their build fails with `The lockfile is out of date`:

   ```sh
   deno task compose stop api worker
   rm package.json
   ```

4. On your computer, check out and deploy the old release, as in step 5 above. It starts the worker,
   so mail that was sent since the upgrade can go out again. If you use Stripe, run
   `deno task compose stop worker` on the server at once.
5. On the server, run `deno task compose restart kv`. Then repeat every change from your list at
   once: until you do, those people and devices can get in. Then, if you use Stripe, follow Recover
   payments, as step 5 above describes, before you start the worker again.
6. Check that Pursekin answers and that your latest transactions from before the upgrade are there.

To upgrade again later, first read
[Upgrading again after a rollback](../postgres-upgrade.md#upgrading-again-after-a-rollback).

[Deploy an update](../deploy-updates.md) has the details of every deploy.

## Next

- [Backups](backups.md)
