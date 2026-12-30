# Backups and recovery

Points are real value to students, so the database must be recoverable. The free Supabase plan has **no** backups you can restore.

## Do this once (owner, about $25 a month)
1. Supabase dashboard, your project, Settings, Billing: upgrade to **Pro**.
2. Database, Backups: you will see **daily backups kept for 7 days**. For second-by-second recovery (Point in Time Recovery) it is an extra paid add-on; daily is enough to start.
3. Put a reminder in your calendar to open Database, Backups once a month and check that yesterday's backup is listed.

## If something goes wrong
- **Wrong points for a few students:** do not restore. Use Admin, Security, find the transaction, Reverse with a reason.
- **Bad migration or lost data:** Supabase, Database, Backups, pick the last good day, Restore. This replaces the whole database with that day, so points earned since are lost. Post a notice in the app first if you can, and tell students.
- After any restore, run `supabase/check_migrations.sql`. Every line should say true.




## Keep a copy of the SQL
The `supabase/` folder in GitHub is the recipe for the whole database. Keep GitHub as your second copy of everything except the data itself.
