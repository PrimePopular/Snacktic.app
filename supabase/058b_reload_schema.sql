-- Run this if the app says it "could not find the function ... in the schema cache".
-- It tells Supabase to notice the newly added functions. It changes nothing else.
notify pgrst, 'reload schema';

-- Shows which gallery functions exist (you should see 6 rows):
select proname from pg_proc where proname like 'admin_gallery%' or proname = 'gallery_report_level' order by 1;
