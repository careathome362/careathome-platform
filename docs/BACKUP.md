# Database backups (SRS NFR-016)

## What runs

`.github/workflows/backup.yml` takes a full `pg_dump` of the live Neon database every day at 02:30 Pakistan
time. It checks that the dump can be read, encrypts it with AES-256 (gpg) and stores it as a GitHub Actions
artifact for 30 days. Neon's own restore history stays on as a second layer.

The starting policy (daily, kept 30 days, restore drill every quarter) follows the suggestion in
[CLIENT_DECISIONS.md](CLIENT_DECISIONS.md). The client can change it.

## Switching it on (once)

In GitHub: **Settings → Secrets and variables → Actions**.

1. Secret `BACKUP_DATABASE_URL`: the **direct** (not `-pooler`) connection string of a Neon role that can read
   every table, for example the database owner. Copy it from the Neon console. Never commit it.
2. Secret `BACKUP_PASSPHRASE`: a long random passphrase. Keep a copy in a password manager. Without it, the
   backups can't be opened.
3. Variable `BACKUP_ENABLED` = `true`.
4. Open **Actions → Daily database backup → Run workflow** once and check that it finishes green.

## Restoring

1. Download the artifact from the run you want and unzip it.
2. Decrypt it: `gpg --decrypt careathome-<date>.dump.gpg > careathome.dump` (it asks for the passphrase).
3. Restore into a **new** Neon branch or a local PostgreSQL 18, never straight over production:
   `pg_restore --no-owner --no-privileges --dbname="<new database URL>" careathome.dump`
4. Check the row counts of `profiles`, `bookings` and `session_records` against the source before you switch
   anything over.

## Restore drill

Every quarter, restore the latest backup into a temporary Neon branch, check the counts, then delete the
branch. Record the date and result in [TEST_RESULTS.md](TEST_RESULTS.md). The last drill passed on December 9, 2026.
