-- Read-only. Run in the Supabase SQL editor to see which accounts have saved game progress, and how far.
-- Use it to spot an account that holds a copy of someone else's levels, then clear it with docs/RESET_GAME_PROGRESS.sql.
select p.username, gp.game_id, gp.updated_at,
       case when gp.game_id = 'fuse' then (gp.data->>'fuse-save')::jsonb->>'level' end as fuse_level,
       case when gp.game_id = 'fuse' then (gp.data->>'fuse-save')::jsonb->>'total' end as fuse_total
  from public.game_progress gp
  join public.profiles p on p.id = gp.user_id
 order by gp.updated_at desc
 limit 100;
