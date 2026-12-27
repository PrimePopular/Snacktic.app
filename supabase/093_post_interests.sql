-- 093: the Feed learns what each person likes. Run after 092. Safe to run twice.
--  * Every post gets hidden topic tags from its words and #hashtags (a plain word list, no AI). Nobody sees the tags.
--  * Likes, reposts, saves and replies add points to that person's interest in the post's topics. Old points fade (half-life 14 days).
--  * Inside each page of the Feed, posts that match the person's interests come first, with a little for freshness, popularity and luck,
--    so about one post in six is something new. Guests and the Snacktic-only view keep the plain order.
--  * The "older popular posts" (feed_resurface) lean towards the person's interests too.

create table if not exists public.topic_words (word text primary key, topic text not null);
alter table public.topic_words enable row level security;
revoke all on public.topic_words from anon, authenticated;

insert into public.topic_words (word, topic)
select w, t from (values
 ('food', 'food,jollof,rice,suya,shawarma,eat,eating,hungry,chop,snack,snacks,pizza,amala,egusi,noodles,indomie,cafeteria,bukka,cook,cooking,meal,breakfast,lunch,dinner,pepper,chicken,burger'),
 ('football', 'football,match,goal,goals,epl,arsenal,chelsea,liverpool,united,barca,madrid,afcon,eagles,league,striker,ucl,referee,penalty,var,transfer'),
 ('school', 'exam,exams,test,cgpa,gpa,lecturer,lecture,lectures,assignment,project,result,results,carryover,class,study,studying,reading,course,semester,timetable,school,sug,orientation,convocation,hod,faculty,department'),
 ('love', 'love,crush,relationship,babe,boyfriend,girlfriend,date,dating,heartbreak,ex,situationship,single,kiss,bae,romance'),
 ('hostel', 'hostel,room,roommate,generator,light,nepa,water,landlord,rent,hall,bunk,gate,off-campus'),
 ('music', 'music,song,songs,afrobeats,burna,wizkid,davido,rema,album,concert,dj,vibe,vibes,playlist,rap,lyrics,singer,asake'),
 ('fashion', 'fashion,outfit,drip,shoes,sneakers,hair,braids,thrift,style,wig,fit,dress,ankara,jeans'),
 ('tech', 'tech,code,coding,phone,iphone,android,laptop,app,wifi,data,network,software,ai,gaming,game,games,startup,developer,website'),
 ('money', 'money,cash,naira,broke,hustle,business,sell,selling,price,transport,fare,allowance,scholarship,job,internship,salary,side,gig,hustles'),
 ('faith', 'church,pray,prayer,god,jesus,fellowship,mosque,bible,quran,worship,amen,faith,pastor'),
 ('funny', 'lol,lmao,meme,memes,funny,joke,jokes,comedy,laugh,skit,banter,omo,abeg'),
 ('events', 'party,event,events,hangout,carnival,gala,festival,show,concert,night,ticket,tickets,outing'),
 ('health', 'gym,fitness,workout,health,sleep,stress,sick,malaria,doctor,mental,exercise,diet'),
 ('news', 'news,government,strike,asuu,election,fuel,tax,policy,president,protest,minister')
) as v(t, ws), unnest(string_to_array(v.ws, ',')) as w
on conflict (word) do nothing;

alter table public.feed_posts add column if not exists topics text[] not null default '{}';

-- Topics of a piece of text (words and #hashtags).
create or replace function public.post_topics(p_text text) returns text[]
language sql stable set search_path = public
as $$
  select coalesce(array_agg(distinct w.topic), '{}')
  from regexp_split_to_table(lower(coalesce(p_text, '')), '[^a-z0-9\-]+') as t(word)
  join public.topic_words w on w.word = t.word;
$$;

create or replace function public.feed_posts_set_topics() returns trigger
language plpgsql set search_path = public
as $$ begin new.topics := public.post_topics(new.body); return new; end $$;
drop trigger if exists feed_posts_topics on public.feed_posts;
create trigger feed_posts_topics before insert or update of body on public.feed_posts for each row execute function public.feed_posts_set_topics();
update public.feed_posts set topics = public.post_topics(body) where topics = '{}';

create table if not exists public.user_interests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  topic text not null,
  score numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.user_interests enable row level security;
revoke all on public.user_interests from anon, authenticated;

-- Internal: add interest. The old score fades first (half-life 14 days).
create or replace function public.bump_interest(p_user uuid, p_topics text[], p_weight numeric) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_user is null or p_topics is null or coalesce(array_length(p_topics, 1), 0) = 0 then return; end if;
  insert into public.user_interests (user_id, topic, score)
    select p_user, t, p_weight from unnest(p_topics) t
  on conflict (user_id, topic) do update
    set score = public.user_interests.score * power(0.5, extract(epoch from (now() - public.user_interests.updated_at)) / 86400.0 / 14) + excluded.score,
        updated_at = now();
end $$;
revoke all on function public.bump_interest(uuid, text[], numeric) from public, anon, authenticated;

create or replace function public.t_interest_like() returns trigger language plpgsql security definer set search_path = public
as $$ begin perform public.bump_interest(new.giver_id, (select topics from public.feed_posts where id = new.post_id), 3); return new; end $$;
drop trigger if exists feed_contrib_interest on public.feed_contributions;
create trigger feed_contrib_interest after insert on public.feed_contributions for each row execute function public.t_interest_like();

create or replace function public.t_interest_repost() returns trigger language plpgsql security definer set search_path = public
as $$ begin perform public.bump_interest(new.user_id, (select topics from public.feed_posts where id = new.post_id), 4); return new; end $$;
drop trigger if exists feed_reposts_interest on public.feed_reposts;
create trigger feed_reposts_interest after insert on public.feed_reposts for each row execute function public.t_interest_repost();

create or replace function public.t_interest_save() returns trigger language plpgsql security definer set search_path = public
as $$ begin perform public.bump_interest(new.user_id, (select topics from public.feed_posts where id = new.post_id), 3); return new; end $$;
drop trigger if exists feed_saves_interest on public.feed_saves;
create trigger feed_saves_interest after insert on public.feed_saves for each row execute function public.t_interest_save();

-- Writing a post, or replying to one, shows what you care about.
create or replace function public.t_interest_post() returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform public.bump_interest(new.author_id, new.topics, 2);
  if new.reply_to is not null then perform public.bump_interest(new.author_id, (select topics from public.feed_posts where id = new.reply_to), 3); end if;
  return new;
end $$;
drop trigger if exists feed_posts_interest on public.feed_posts;
create trigger feed_posts_interest after insert on public.feed_posts for each row execute function public.t_interest_post();

-- How well a post's topics match a person (faded points, 0 = no match).
create or replace function public.post_affinity(p_user uuid, p_topics text[]) returns numeric
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(i.score * power(0.5, extract(epoch from (now() - i.updated_at)) / 86400.0 / 14)), 0)
  from public.user_interests i where i.user_id = p_user and i.topic = any (p_topics);
$$;
revoke all on function public.post_affinity(uuid, text[]) from public, anon, authenticated;

-- The timeline: newest first; inside each page, posts the person is likely to care about move up. Snacktic-only view and guests: plain order.
drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[]; uid uuid := auth.uid();
begin
  if uid is null or coalesce(p_official, false) then
    select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
      select p.id, p.created_at from public.feed_posts p
       where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
       order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) x;
  else
    select coalesce(array_agg(x.id order by x.rank desc), '{}') into ids from (
      select c.id,
             least(public.post_affinity(uid, c.topics), 12) / 6.0
             + 1.0 / (1 + extract(epoch from (now() - c.created_at)) / 3600.0 / 24)
             + least(ln(1 + c.views + 5 * (select count(*) from public.feed_contributions k where k.post_id = c.id and k.undone_at is null)), 4) / 8.0
             + random() * 0.7 as rank
        from (select p.id, p.created_at, p.topics, p.views from public.feed_posts p
               where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
               order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) c) x;
  end if;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

-- Older popular posts: lean towards what the person likes.
drop function if exists public.feed_resurface(integer);
create or replace function public.feed_resurface(p_limit integer default 4)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[]; uid uuid := auth.uid();
begin
  select coalesce(array_agg(y.id order by y.pick desc), '{}') into ids from (
    select z.id, z.pick from (
      select s.id, s.pick from (
        select p.id,
               (p.views + 5 * (select count(*) from public.feed_contributions c where c.post_id = p.id and c.undone_at is null))::numeric
                 / power(extract(epoch from (now() - p.created_at)) / 3600.0 + 2, 0.8) as score,
               case when uid is null then 0 else least(public.post_affinity(uid, p.topics), 12) / 6.0 end + random() as pick
          from public.feed_posts p
         where p.deleted_at is null and p.expires_at > now() and p.reply_to is null
           and p.created_at > now() - interval '14 days' and p.created_at < now() - interval '6 hours') s
      order by s.score desc limit 25) z
    order by z.pick desc limit greatest(0, least(coalesce(p_limit, 4), 4))) y;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

revoke all on function public.feed_list(integer, timestamptz, boolean), public.feed_resurface(integer) from public;
grant execute on function public.feed_list(integer, timestamptz, boolean), public.feed_resurface(integer) to anon, authenticated;
notify pgrst, 'reload schema';
