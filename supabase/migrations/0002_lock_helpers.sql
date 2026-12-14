-- Fixes from Supabase's security check (Advisors), Dec 13 2026.

-- 1. Pin the search path on the two small helpers.
alter function public.app_today() set search_path = public;
alter function public.random_code(int) set search_path = public;

-- 2. Helper checks used inside the security rules: signed-in users need them
--    (the rules run as the signed-in user), but logged-out visitors don't.
revoke execute on function public.can_view_student(uuid), public.my_role(),
  public.i_teach_class(uuid), public.i_am_in_class(uuid), public.is_my_teacher(uuid),
  public.random_code(int), public.app_today()
  from public, anon;
grant execute on function public.can_view_student(uuid), public.my_role(),
  public.i_teach_class(uuid), public.i_am_in_class(uuid), public.is_my_teacher(uuid),
  public.random_code(int), public.app_today()
  to authenticated;

-- 3. The sign-up trigger should only ever run as a trigger, never be called directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Note: Advisors will still list add_log, buy_item, answer_quest, record_game, join_class,
-- link_child, create_class and delete_my_account as "callable by signed-in users".
-- That is on purpose: they are the app's actions, and each one checks who is calling.
