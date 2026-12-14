# Hifz Bowl (practice app)

A small practice app for learning the tools before building the real one.
Students log hifz, earn coins, play a retro football game, answer Quest questions,
buy upgrades in the Market and climb a League table. Teachers and parents see and
log readings for their students.

**Tools it uses:** Vite (builds the web app), Supabase (logins + database),
Capacitor (turns it into an iPhone/Android app), GitHub (stores the code).

## What's in the folder

| Folder / file | What it is |
|---|---|
| `src/` | The app: screens, game, and the code that talks to Supabase |
| `src/game/football.js` | The football game |
| `src/backend/supabase.js` | Talks to your real Supabase project |
| `src/backend/demo.js` | Pretend backend for trying the app with no Supabase |
| `supabase/migrations/0001_init.sql` | All tables and security rules. Paste into Supabase once |
| `supabase/tests/` | Tests that prove the security rules work |
| `tests/` | Click-through test and game-balance test |
| `.env.example` | Where your Supabase keys go (copy to `.env`) |

---

## 1. Run it on your Mac (demo mode, about 5 minutes)

1. Install **Node.js LTS** from nodejs.org (one time).
2. Unzip the folder somewhere easy, e.g. `Documents`.
3. Open **Terminal** and type (press Enter after each line):
   ```
   cd ~/Documents/hifz-bowl
   npm install
   npm run dev
   ```
4. Open the `Local:` link it prints (http://localhost:5173).
5. Tap **Enter as student**, **teacher** or **parent** to look around.
   - To see it on your iPhone: phone on the same Wi-Fi, open the `Network:` link.
6. To stop: click the Terminal window and press `Control + C`.

## 2. Connect Supabase (about 10 minutes)

1. In Supabase, open your **hifz-bowl** project.
2. **Already done for the "Hifz Bowl Test" project** (Claude applied both files through the
   Supabase connector and tested them live). For a fresh project: **SQL Editor > New query**,
   paste `supabase/migrations/0001_init.sql`, Run, then do the same with `0002_lock_helpers.sql`.
3. **Authentication > Sign In / Providers > Email:** turn **off** "Confirm email", then Save.
   (Test project only. Supabase's built-in email can only send to your own team's
   addresses, so test accounts would never get the confirmation email.)
4. **Project Settings > API Keys:** copy the **Project URL** and the
   **anon / publishable** key. Never copy the `service_role` / secret key into the app.
5. In the project folder, copy `.env.example` to a new file named `.env` and paste:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ... (or sb_publishable_...)
   ```
6. Stop and restart `npm run dev`. The yellow "Demo mode" bar is gone: you're live.
7. Make three test accounts with **Sign up**. If your email allows `+` aliases (Gmail does):
   - Teacher: `you+teacher@gmail.com`
   - Parent: `you+parent@gmail.com`
   - Student: `you+student@gmail.com`
8. Try it: teacher creates a class, student joins with the code, parent links with the
   student's Parent code, teacher logs a reading, student plays the league game.
9. In Supabase **Table Editor** you can watch the rows appear.

## 3. GitHub

`.env` is listed in `.gitignore`, so your keys are never uploaded.
Once the empty private repo exists, either Claude pushes it (after asking you), or in Terminal:
```
git remote add origin https://github.com/Propel-Paradise/hifz-bowl.git
git push -u origin main
```

## 4. Put it on your iPhone (Capacitor + Xcode)

1. **Before the first App Store upload**, change `appId` in `capacitor.config.json` from
   `com.example.hifzbowl` to your own, e.g. `com.yourname.hifzbowl`.
   Apple locks this ID once a build is uploaded.
2. Needs Node 24 or newer (`node -v`) and Xcode with the iOS platform installed. In Terminal:
   ```
   sudo xcode-select -s /Applications/Xcode.app
   npm install
   npm run build
   npx cap add ios
   npx cap open ios
   ```
   (Capacitor 9 uses Apple's Swift Package Manager, so CocoaPods is not needed.)
   To test without a phone, pick an iPhone under **iOS Simulators** at the top of Xcode and press ▶.
   Xcode opens.
3. In Xcode: click **App** in the left list > **Signing & Capabilities** > pick your **Team**.
4. Plug in your iPhone, choose it at the top, press **Run** (▶).
   First time only: on the phone, **Settings > General > VPN & Device Management** > trust yourself.
5. After any code change: `npm run ios` again.

Android is the same with `npx cap add android` and `npm run android` (needs Android Studio).

## 5. How the anti-cheat works

- The app can **read** only what the security rules allow (a student sees only themselves,
  a teacher sees only their classes, a parent only their linked children).
- The app can **never write** to tables directly. Coins, logs, purchases and games only change
  through database functions that check who is asking first.
- Quest answers are checked by the server, not the phone.
- Logs show **who entered them**. A student's own log is marked "self-reported" and earns half coins.
- The league game unlocks only after a reading is logged that day, and only one counts per day.
  Quitting a league game counts as a forfeit.
- Known gap (fine for practice): the football score comes from the phone, so it's capped and
  the reward is small. The real app would need a stronger check.

## 6. Tests

```
python3 supabase/tests/test_rules.py   # 42 checks of the security rules (needs local Postgres)
python3 tests/e2e_demo.py              # clicks through every screen on a phone-size browser
python3 tests/balance.py               # a bot plays 40 games per stat level
```
Bot results at the time of writing (stats 1-5 = upgrade level, teams start at 2):
level 1 wins ~18%, level 2 ~55%, level 3 ~95%, level 5 ~100%.
