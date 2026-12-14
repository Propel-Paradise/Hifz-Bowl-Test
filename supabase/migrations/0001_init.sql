-- Hifz Bowl (test app): tables, roles and security rules.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
--
-- The big idea: the phone app can READ what it is allowed to see,
-- but it can NEVER write coins, stats or logs directly.
-- Every change goes through a function below that checks who you are first.

-- ============ Helpers ============

-- "Today" for the app. Fixed to Eastern time for this test app.
create or replace function public.app_today()
returns date language sql stable as $$
  select (now() at time zone 'America/New_York')::date
$$;

create or replace function public.random_code(len int default 6)
returns text language sql volatile as $$
  -- No 0/O or 1/I so codes are easy to read aloud.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, len)
$$;

-- ============ Tables ============

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'teacher', 'parent')),
  display_name text not null check (char_length(display_name) between 1 and 40),
  link_code text unique,            -- students only: a parent enters this to link
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create table public.parent_links (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  linked_at timestamptz not null default now(),
  primary key (parent_id, student_id)
);

create table public.hifz_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  kind text not null check (kind in ('sabaq', 'sabqi', 'manzil')),
  juz int not null check (juz between 1 and 30),
  detail text check (char_length(detail) <= 120),
  lines int not null default 0 check (lines between 0 and 200),
  mistakes int not null default 0 check (mistakes between 0 and 99),
  hesitations int not null default 0 check (hesitations between 0 and 99),
  coins_awarded int not null default 0,
  entered_by uuid not null references public.profiles(id),
  entered_role text not null,       -- who typed it: student, teacher or parent
  created_at timestamptz not null default now()
);
create index on public.hifz_logs (student_id, log_date);

create table public.game_state (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  team_name text not null default 'My Team',
  coins int not null default 50 check (coins >= 0),
  speed int not null default 2 check (speed between 1 and 5),
  hands int not null default 2 check (hands between 1 and 5),
  arm int not null default 2 check (arm between 1 and 5),
  defense int not null default 2 check (defense between 1 and 5),
  jersey text not null default 'brown',
  wins int not null default 0,
  losses int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.market_items (
  id text primary key,
  name text not null,
  description text not null,
  price int not null check (price > 0),
  stat text check (stat in ('speed', 'hands', 'arm', 'defense')),
  jersey text,                      -- cosmetic items set a jersey colour
  sort int not null default 0
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.market_items(id),
  price int not null,
  created_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  game_date date not null,
  opponent text not null,
  our_score int not null check (our_score between 0 and 99),
  their_score int not null check (their_score between 0 and 99),
  coins_awarded int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.games (student_id, game_date);

-- Juz Amma surahs, used to check Quest answers on the server.
create table public.surahs (
  number int primary key,
  name text not null
);

create table public.quest_answers (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  answer_date date not null,
  kind text not null,
  surah int not null,
  choice int not null,
  correct boolean not null,
  coins_awarded int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.quest_answers (student_id, answer_date);

-- ============ Who can see a student? ============
-- The student, their teacher (through a class), or a linked parent.

create or replace function public.can_view_student(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select sid = auth.uid()
    or exists (select 1 from class_members cm join classes c on c.id = cm.class_id
               where cm.student_id = sid and c.teacher_id = auth.uid())
    or exists (select 1 from parent_links pl
               where pl.student_id = sid and pl.parent_id = auth.uid())
$$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- These helpers read classes and members without triggering each other's rules
-- (rules that check each other directly would loop forever).
create or replace function public.i_teach_class(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes where id = cid and teacher_id = auth.uid())
$$;

create or replace function public.i_am_in_class(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members where class_id = cid and student_id = auth.uid())
$$;

create or replace function public.is_my_teacher(tid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes c join class_members cm on cm.class_id = c.id
                 where c.teacher_id = tid and cm.student_id = auth.uid())
$$;

-- ============ New sign-ups ============
-- When someone signs up, make their profile from what the sign-up form sent.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'student');
  n text := left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'New user'), 40);
  code text;
begin
  if r not in ('student', 'teacher', 'parent') then r := 'student'; end if;
  if r = 'student' then
    loop
      code := random_code(6);
      exit when not exists (select 1 from profiles where link_code = code);
    end loop;
  end if;
  insert into profiles (id, role, display_name, link_code) values (new.id, r, n, code);
  if r = 'student' then
    insert into game_state (student_id, team_name) values (new.id, left(n, 20) || '''s Team');
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Actions (the only way to change data) ============

create or replace function public.create_class(p_name text)
returns public.classes language plpgsql security definer set search_path = public as $$
declare c classes; code text;
begin
  if my_role() is distinct from 'teacher' then raise exception 'Only teachers can create classes'; end if;
  loop
    code := random_code(6);
    exit when not exists (select 1 from classes where join_code = code);
  end loop;
  insert into classes (teacher_id, name, join_code) values (auth.uid(), trim(p_name), code) returning * into c;
  return c;
end $$;

create or replace function public.join_class(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  if my_role() is distinct from 'student' then raise exception 'Only students can join a class'; end if;
  select * into c from classes where join_code = upper(trim(p_code));
  if not found then raise exception 'No class has that code'; end if;
  insert into class_members (class_id, student_id) values (c.id, auth.uid()) on conflict do nothing;
  return c.name;
end $$;

create or replace function public.link_child(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare s profiles;
begin
  if my_role() is distinct from 'parent' then raise exception 'Only parents can link a child'; end if;
  select * into s from profiles where link_code = upper(trim(p_code)) and role = 'student';
  if not found then raise exception 'No student has that code'; end if;
  insert into parent_links (parent_id, student_id) values (auth.uid(), s.id) on conflict do nothing;
  return s.display_name;
end $$;

-- Log a reading. Coins: sabaq 20, sabqi 15, manzil 15, minus 2 per mistake
-- and 1 per hesitation. Only the first log of each kind per day pays.
-- A student logging for themselves gets half (a teacher or parent counts in full).
create or replace function public.add_log(
  p_student uuid, p_date date, p_kind text, p_juz int, p_detail text,
  p_lines int, p_mistakes int, p_hesitations int)
returns json language plpgsql security definer set search_path = public as $$
declare
  me text := my_role();
  base int; v_coins int := 0; paid_already boolean;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not can_view_student(p_student) then raise exception 'You cannot log for this student'; end if;
  if (select role from profiles where id = p_student) <> 'student' then raise exception 'Not a student'; end if;
  if p_date > app_today() or p_date < app_today() - 7 then
    raise exception 'Date must be within the last 7 days';
  end if;

  base := case p_kind when 'sabaq' then 20 when 'sabqi' then 15 when 'manzil' then 15 else null end;
  if base is null then raise exception 'Unknown kind'; end if;

  select exists (select 1 from hifz_logs where student_id = p_student and log_date = p_date
                 and kind = p_kind and coins_awarded > 0) into paid_already;
  if not paid_already then
    v_coins := greatest(0, base - 2 * coalesce(p_mistakes, 0) - coalesce(p_hesitations, 0));
    if me = 'student' then v_coins := v_coins / 2; end if;
  end if;

  insert into hifz_logs (student_id, log_date, kind, juz, detail, lines, mistakes, hesitations,
                         coins_awarded, entered_by, entered_role)
  values (p_student, p_date, p_kind, p_juz, nullif(trim(p_detail), ''), coalesce(p_lines, 0),
          coalesce(p_mistakes, 0), coalesce(p_hesitations, 0), v_coins, auth.uid(), me);

  update game_state set coins = game_state.coins + v_coins, updated_at = now() where student_id = p_student;
  return json_build_object('coins', v_coins);
end $$;

create or replace function public.buy_item(p_item text)
returns json language plpgsql security definer set search_path = public as $$
declare it market_items; gs game_state; cur int;
begin
  if my_role() is distinct from 'student' then raise exception 'Only students can buy'; end if;
  select * into it from market_items where id = p_item;
  if not found then raise exception 'No such item'; end if;
  select * into gs from game_state where student_id = auth.uid() for update;
  if gs.coins < it.price then raise exception 'Not enough coins'; end if;

  if it.stat is not null then
    execute format('select %I from game_state where student_id = $1', it.stat) into cur using auth.uid();
    if cur >= 5 then raise exception 'That stat is already maxed'; end if;
    execute format('update game_state set %I = %I + 1 where student_id = $1', it.stat, it.stat) using auth.uid();
  end if;
  if it.jersey is not null then
    update game_state set jersey = it.jersey where student_id = auth.uid();
  end if;

  update game_state set coins = coins - it.price, updated_at = now() where student_id = auth.uid();
  insert into purchases (student_id, item_id, price) values (auth.uid(), it.id, it.price);
  return json_build_object('ok', true);
end $$;

-- Quest: the server checks the answer, so the app can't claim a wrong one is right.
-- kind 'number': choice = the surah's number.  kind 'next': choice = the surah that comes after.
-- 1 coin per right answer, up to 20 coins a day.
create or replace function public.answer_quest(p_kind text, p_surah int, p_choice int)
returns json language plpgsql security definer set search_path = public as $$
declare ok boolean; answer int; earned_today int; v_coins int := 0;
begin
  if my_role() is distinct from 'student' then raise exception 'Only students play Quest'; end if;
  if not exists (select 1 from surahs where number = p_surah) then raise exception 'Unknown surah'; end if;
  if p_kind = 'number' then answer := p_surah;
  elsif p_kind = 'next' then
    if p_surah >= 114 then raise exception 'No surah after al-Nas'; end if;
    answer := p_surah + 1;
  else raise exception 'Unknown question kind'; end if;
  ok := (p_choice = answer);

  select coalesce(sum(coins_awarded), 0) into earned_today from quest_answers
   where student_id = auth.uid() and answer_date = app_today();
  if ok and earned_today < 20 then v_coins := 1; end if;

  insert into quest_answers (student_id, answer_date, kind, surah, choice, correct, coins_awarded)
  values (auth.uid(), app_today(), p_kind, p_surah, p_choice, ok, v_coins);
  update game_state set coins = game_state.coins + v_coins where student_id = auth.uid();
  return json_build_object('correct', ok, 'answer', answer, 'coins', v_coins);
end $$;

-- League game. Needs a hifz log today. One league game a day counts.
-- Win 30 coins, loss 10. (Scores come from the phone, so they're capped and
-- rewards are small. A real app would check more.)
create or replace function public.record_game(p_opponent text, p_our int, p_their int)
returns json language plpgsql security definer set search_path = public as $$
declare v_coins int; won boolean;
begin
  if my_role() is distinct from 'student' then raise exception 'Only students play league games'; end if;
  if not exists (select 1 from hifz_logs where student_id = auth.uid() and log_date = app_today()) then
    raise exception 'Log a reading today to unlock the league game';
  end if;
  if exists (select 1 from games where student_id = auth.uid() and game_date = app_today()) then
    raise exception 'Today''s league game is already played';
  end if;
  won := p_our > p_their;
  v_coins := case when won then 30 else 10 end;
  insert into games (student_id, game_date, opponent, our_score, their_score, coins_awarded)
  values (auth.uid(), app_today(), left(p_opponent, 40), least(greatest(p_our, 0), 99),
          least(greatest(p_their, 0), 99), v_coins);
  update game_state set coins = game_state.coins + v_coins,
         wins = wins + (case when won then 1 else 0 end),
         losses = losses + (case when won then 0 else 1 end),
         updated_at = now()
   where student_id = auth.uid();
  return json_build_object('coins', v_coins, 'won', won);
end $$;

-- Every signed-in user may delete their own account (Apple requires this).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

-- ============ Security rules (row level security) ============

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.parent_links enable row level security;
alter table public.hifz_logs enable row level security;
alter table public.game_state enable row level security;
alter table public.market_items enable row level security;
alter table public.purchases enable row level security;
alter table public.games enable row level security;
alter table public.surahs enable row level security;
alter table public.quest_answers enable row level security;

-- Reading. No insert/update/delete policies at all: writes only happen through the functions above.
create policy "see allowed profiles" on public.profiles for select to authenticated
  using (can_view_student(id) or is_my_teacher(id));
create policy "see my classes" on public.classes for select to authenticated
  using (teacher_id = auth.uid() or i_am_in_class(id));
create policy "see class members" on public.class_members for select to authenticated
  using (student_id = auth.uid() or i_teach_class(class_id));
create policy "see parent links" on public.parent_links for select to authenticated
  using (parent_id = auth.uid() or student_id = auth.uid());
create policy "see allowed logs" on public.hifz_logs for select to authenticated using (can_view_student(student_id));
create policy "see allowed game" on public.game_state for select to authenticated using (can_view_student(student_id));
create policy "see allowed purchases" on public.purchases for select to authenticated using (can_view_student(student_id));
create policy "see allowed games" on public.games for select to authenticated using (can_view_student(student_id));
create policy "see allowed quest" on public.quest_answers for select to authenticated using (can_view_student(student_id));
create policy "market is public" on public.market_items for select to authenticated using (true);
create policy "surahs are public" on public.surahs for select to authenticated using (true);

-- Only signed-in users may call the actions.
revoke execute on function public.create_class(text), public.join_class(text), public.link_child(text),
  public.add_log(uuid, date, text, int, text, int, int, int), public.buy_item(text),
  public.answer_quest(text, int, int), public.record_game(text, int, int), public.delete_my_account()
  from public, anon;
grant execute on function public.create_class(text), public.join_class(text), public.link_child(text),
  public.add_log(uuid, date, text, int, text, int, int, int), public.buy_item(text),
  public.answer_quest(text, int, int), public.record_game(text, int, int), public.delete_my_account()
  to authenticated;

-- ============ Starting data ============

insert into public.market_items (id, name, description, price, stat, jersey, sort) values
  ('cleats',  'Speed Cleats',  'Receivers run faster (+1 Speed)',          60, 'speed',   null,    1),
  ('gloves',  'Sticky Gloves', 'Easier catches (+1 Hands)',                60, 'hands',   null,    2),
  ('arm',     'Cannon Arm',    'Throw farther and faster (+1 Arm)',        60, 'arm',     null,    3),
  ('wall',    'Iron Wall',     'Opponents score less (+1 Defense)',        80, 'defense', null,    4),
  ('j-green', 'Olive Jersey',  'Cosmetic: olive green kit',                40, null,      'olive', 5),
  ('j-navy',  'Navy Jersey',   'Cosmetic: navy kit',                       40, null,      'navy',  6),
  ('j-sand',  'Sand Jersey',   'Cosmetic: sand kit',                       40, null,      'sand',  7);

insert into public.surahs (number, name) values
  (78,'al-Naba'''),(79,'al-Nazi''at'),(80,'''Abasa'),(81,'al-Takwir'),(82,'al-Infitar'),
  (83,'al-Mutaffifin'),(84,'al-Inshiqaq'),(85,'al-Buruj'),(86,'al-Tariq'),(87,'al-A''la'),
  (88,'al-Ghashiyah'),(89,'al-Fajr'),(90,'al-Balad'),(91,'al-Shams'),(92,'al-Layl'),
  (93,'al-Duha'),(94,'al-Sharh'),(95,'al-Tin'),(96,'al-''Alaq'),(97,'al-Qadr'),
  (98,'al-Bayyinah'),(99,'al-Zalzalah'),(100,'al-''Adiyat'),(101,'al-Qari''ah'),(102,'al-Takathur'),
  (103,'al-''Asr'),(104,'al-Humazah'),(105,'al-Fil'),(106,'Quraysh'),(107,'al-Ma''un'),
  (108,'al-Kawthar'),(109,'al-Kafirun'),(110,'al-Nasr'),(111,'al-Masad'),(112,'al-Ikhlas'),
  (113,'al-Falaq'),(114,'al-Nas');
