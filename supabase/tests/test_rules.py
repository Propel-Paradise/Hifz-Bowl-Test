"""Local test of the database rules. Run: python3 supabase/tests/test_rules.py
Builds a fresh local database, loads the migration, then acts as different users
to check each person can only see and do what they should."""
import os, subprocess, sys, psycopg2

HERE = os.path.dirname(os.path.abspath(__file__))
DB = "hifzbowl_test"
subprocess.run(["sudo", "-u", "postgres", "psql", "-q", "-c", f"drop database if exists {DB}"], check=True)
subprocess.run(["sudo", "-u", "postgres", "psql", "-q", "-c", f"create database {DB}"], check=True)
import glob
migrations = sorted(glob.glob(os.path.join(HERE, "..", "migrations", "*.sql")))
for f in [os.path.join(HERE, "auth_stub.sql")] + migrations:
    r = subprocess.run(["sudo", "-u", "postgres", "psql", "-q", "-v", "ON_ERROR_STOP=1", "-d", DB, "-f", f],
                       capture_output=True, text=True)
    if r.returncode:
        print(r.stderr); sys.exit(1)

conn = psycopg2.connect(dbname=DB, user="postgres", password=os.environ.get("PGPASSWORD", "localtest"), host="127.0.0.1")
conn.autocommit = True
passed = failed = 0

def admin(sql, *a):
    with conn.cursor() as c:
        c.execute("reset role; select set_config('request.jwt.claim.sub', '', false)")
        c.execute(sql, a)
        return c.fetchall() if c.description else None

def new_user(name, role):
    return admin("insert into auth.users (email, raw_user_meta_data) values (%s, %s) returning id",
                 f"{name}@test.local", f'{{"role":"{role}","display_name":"{name}"}}')[0][0]

def as_user(uid, sql, *a):
    with conn.cursor() as c:
        c.execute("set role authenticated; select set_config('request.jwt.claim.sub', %s, false)", (uid,))
        try:
            c.execute(sql, a)
            return c.fetchall() if c.description else None
        finally:
            c.execute("reset role")

def check(name, cond):
    global passed, failed
    if cond: passed += 1; print("  ok   ", name)
    else: failed += 1; print("  FAIL ", name)

def no_effect(name, uid, sql, *a):
    """Blocked edits either error or quietly change zero rows. Both are safe."""
    try:
        rows = as_user(uid, sql, *a)
        check(name, not rows)
    except psycopg2.Error:
        check(name, True)

def blocked(name, uid, sql, *a):
    try:
        as_user(uid, sql, *a)
        check(name + " (should be blocked)", False)
    except psycopg2.Error as e:
        check(name, True)

amina = new_user("Amina", "student")
yusuf = new_user("Yusuf", "student")
teacher = new_user("Ustadha", "teacher")
parent = new_user("Mom", "parent")
other_parent = new_user("OtherMom", "parent")

print("Sign-up")
check("student gets profile + link code", admin("select link_code from profiles where id=%s", amina)[0][0] is not None)
check("student starts with 50 coins", admin("select coins from game_state where student_id=%s", amina)[0][0] == 50)
check("teacher has no game", admin("select count(*) from game_state where student_id=%s", teacher)[0][0] == 0)
bad = admin("insert into auth.users (email, raw_user_meta_data) values ('x@t', '{\"role\":\"admin\"}') returning id")[0][0]
check("unknown role becomes student", admin("select role from profiles where id=%s", bad)[0][0] == "student")

print("Classes and links")
cls = as_user(teacher, "select * from create_class('Hifz A')")
code = cls[0][3]
blocked("student cannot create class", amina, "select create_class('x')")
check("student joins with code", as_user(amina, "select join_class(%s)", code.lower())[0][0] == "Hifz A")
blocked("teacher cannot join a class", teacher, "select join_class(%s)", code)
blocked("bad code fails", yusuf, "select join_class('ZZZZZZ')")
amina_link = admin("select link_code from profiles where id=%s", amina)[0][0]
check("parent links child", as_user(parent, "select link_child(%s)", amina_link)[0][0] == "Amina")
blocked("student cannot link child", yusuf, "select link_child(%s)", amina_link)

print("Who can see what")
check("teacher sees Amina's profile", len(as_user(teacher, "select * from profiles where id=%s", amina)) == 1)
check("teacher cannot see Yusuf (not in class)", len(as_user(teacher, "select * from profiles where id=%s", yusuf)) == 0)
check("parent sees Amina's game", len(as_user(parent, "select * from game_state where student_id=%s", amina)) == 1)
check("other parent sees nothing", len(as_user(other_parent, "select * from game_state")) == 0)
check("Yusuf cannot see Amina", len(as_user(yusuf, "select * from game_state where student_id=%s", amina)) == 0)
check("Amina sees her teacher's name", len(as_user(amina, "select * from profiles where id=%s", teacher)) == 1)
check("Amina sees her class", len(as_user(amina, "select * from classes")) == 1)

print("No direct writes (cheating)")
no_effect("student cannot set own coins", amina, "update game_state set coins = 99999 where student_id = auth.uid() returning 1")
r = admin("select coins from game_state where student_id=%s", amina)[0][0]
check("coins unchanged after attempt", r == 50)
blocked("student cannot insert a log directly", amina,
        "insert into hifz_logs (student_id, log_date, kind, juz, entered_by, entered_role) values (auth.uid(), now(), 'sabaq', 8, auth.uid(), 'teacher') returning 1")
no_effect("student cannot delete purchases", amina, "delete from purchases returning 1")
no_effect("teacher cannot edit market prices", teacher, "update market_items set price = 1 returning 1")

print("Logging readings")
r = as_user(teacher, "select add_log(%s, app_today(), 'sabaq', 8, 'al-A''raf 1-10', 15, 1, 2)", amina)[0][0]
check("teacher log pays 20-2-2 = 16", r["coins"] == 16)
r = as_user(teacher, "select add_log(%s, app_today(), 'sabaq', 8, 'again', 15, 0, 0)", amina)[0][0]
check("second sabaq same day pays 0", r["coins"] == 0)
r = as_user(amina, "select add_log(auth.uid(), app_today(), 'manzil', 30, '', 0, 0, 0)")[0][0]
check("student self-log pays half (15 -> 7)", r["coins"] == 7)
check("self-log is marked as entered by student",
      admin("select entered_role from hifz_logs where kind='manzil' and student_id=%s", amina)[0][0] == "student")
blocked("other parent cannot log for Amina", other_parent,
        "select add_log(%s, app_today(), 'sabaq', 8, '', 0, 0, 0)", amina)
blocked("teacher cannot log for Yusuf", teacher, "select add_log(%s, app_today(), 'sabaq', 8, '', 0, 0, 0)", yusuf)
blocked("future date rejected", teacher, "select add_log(%s, app_today() + 1, 'sabqi', 8, '', 0, 0, 0)", amina)
blocked("juz 31 rejected", teacher, "select add_log(%s, app_today(), 'sabqi', 31, '', 0, 0, 0)", amina)
check("coins now 50+16+7 = 73", admin("select coins from game_state where student_id=%s", amina)[0][0] == 73)

print("Market")
as_user(amina, "select buy_item('cleats')")
gs = admin("select coins, speed from game_state where student_id=%s", amina)[0]
check("bought cleats: 73-60 = 13 coins, speed 2 -> 3", gs == (13, 3))
blocked("not enough coins", amina, "select buy_item('wall')")
blocked("parent cannot buy", parent, "select buy_item('j-navy')")

print("Quest")
r = as_user(amina, "select answer_quest('number', 112, 112)")[0][0]
check("right answer pays 1", r["correct"] and r["coins"] == 1)
r = as_user(amina, "select answer_quest('next', 112, 114)")[0][0]
check("wrong answer is caught by server", (not r["correct"]) and r["answer"] == 113 and r["coins"] == 0)
for _ in range(25):
    as_user(amina, "select answer_quest('number', 100, 100)")
check("quest pays at most 20 a day",
      admin("select sum(coins_awarded) from quest_answers where student_id=%s", amina)[0][0] == 20)

print("League")
blocked("Yusuf has no log today, game locked", yusuf, "select record_game('Falcons', 21, 7)")
r = as_user(amina, "select record_game('Falcons', 21, 14)")[0][0]
check("win pays 30", r["won"] and r["coins"] == 30)
blocked("second league game same day blocked", amina, "select record_game('Falcons', 99, 0)")
check("wins = 1", admin("select wins from game_state where student_id=%s", amina)[0][0] == 1)

print("Account deletion")
as_user(other_parent, "select delete_my_account()")
check("account removed", admin("select count(*) from profiles where id=%s", other_parent)[0][0] == 0)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
