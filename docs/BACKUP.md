# Database backups (SRS NFR-016)

## What runs

- **Every day at 02:30 Pakistan time** (`.github/workflows/backup.yml`): a full copy (`pg_dump`) of the live Neon
  database. Before it is stored, the copy is restored into a throwaway database on GitHub's machine and every
  table's rows are compared with the live database, so a broken backup fails loudly the same night. The copy is
  then encrypted (AES-256, gpg) and kept in GitHub Actions for 30 days. It wakes Neon once a day for a few minutes.
- **On the 1st of every month** (`.github/workflows/restore-drill.yml`): the newest stored backup is downloaded,
  decrypted with your passphrase and restored into a throwaway database. This proves the stored file and the
  passphrase both work. It does not touch Neon at all.
- Neon's own restore history stays on as a second layer.

If a backup or drill fails, GitHub emails you (like the uptime check, see [MONITORING.md](MONITORING.md)).

## Switch it on (about 5 minutes, once)

You need: the Neon owner connection string (the `DATABASE_MIGRATION_URL` line in your `.env.neon`).

1. Make the passphrase. In Git Bash: `openssl rand -base64 32`. Copy the result. Save it in a password manager
   (or write it down and keep it safe). **Without it, no backup can ever be opened.**
2. GitHub → the repository → **Settings → Secrets and variables → Actions**.
3. **Secrets** tab → **New repository secret**:
   - Name `BACKUP_DATABASE_URL`, value: the `DATABASE_MIGRATION_URL` value from `.env.neon` (without quotes).
     If it contains `-pooler`, remove `-pooler` from the host name (backups need the direct connection).
   - Name `BACKUP_PASSPHRASE`, value: the passphrase from step 1.
4. **Variables** tab → **New repository variable**: name `BACKUP_ENABLED`, value `true`.
5. **Actions → Daily database backup → Run workflow**. After 2–3 minutes it should be green, and the step
   "Prove the backup restores" says "Restore check passed".

## First restore drill (2 minutes, right after step 5)

1. **Actions → Restore drill → Run workflow**.
2. When it is green, open the run. The summary says "Restore drill passed" with the number of tables and rows.
3. Write the date and result in [TEST_RESULTS.md](TEST_RESULTS.md) (for the supervisor and the SRS).

After that the drill runs by itself every month. Check its result when you get the monthly email or visit Actions.

## Restoring for real (only if data was lost)

Never restore straight over the live database. Restore into a new Neon branch first, check it, then decide.

1. Actions → Daily database backup → the run from the day you want → **Artifacts** → download and unzip it.
2. Decrypt in Git Bash: `gpg --decrypt careathome-<date>.dump.gpg > careathome.dump` (it asks for the passphrase).
3. Neon console → **Branches → Create branch** (an empty one), copy its direct connection string.
4. `pg_restore --no-owner --no-privileges --dbname="<new branch URL>" careathome.dump`
5. Compare the row counts of `profiles`, `bookings` and `session_records` with what you expect, then point the
   app at the restored branch (Vercel environment variables) or copy the lost rows back. Ask for help for this step.

Neon's free plan also keeps a short restore history: **Neon → Branches → production → Restore** can roll back to a
point in time within that window, which is faster for a recent mistake.

## History

- December 9, 2026: manual restore drill passed (local copy, restore-tested).
- December 19, 2026: automatic restore check added to the daily backup and a monthly restore drill workflow;
  both tested in a container (75 tables restored with matching row counts; encryption round-trip checked).
