"""Click through the app in DEMO mode on a phone-sized screen.
Run: npx vite build && npx vite preview --port 4173 & python3 tests/e2e_demo.py"""
import os, sys
from playwright.sync_api import sync_playwright

URL = os.environ.get("APP_URL", "http://localhost:4173")
OUT = os.environ.get("SHOTS", "/tmp/shots")
os.makedirs(OUT, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=f"{OUT}/{name}.png", full_page=False)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))

    page.goto(URL); page.wait_for_selector("text=Hifz Bowl")
    shot(page, "01-login")

    # Student
    page.click("text=Enter as student"); page.wait_for_selector("text=Hi, Demo Student")
    shot(page, "02-student-home")
    assert page.is_visible("text=Locked"), "league should be locked before logging"

    page.click("nav >> text=Hifz"); page.wait_for_selector("text=Log a reading")
    page.fill("input[name=juz]", "8"); page.fill("input[name=detail]", "al-A'raf 1-10")
    page.click("text=Save reading"); page.wait_for_selector("text=+10 coins")  # sabaq 20, self-log halves
    page.wait_for_selector("text=self-reported")
    shot(page, "03-hifz")

    page.click("nav >> text=Play"); page.wait_for_selector("text=Play league game")
    shot(page, "04-play")
    page.click("text=Practice (no coins)"); page.wait_for_selector("canvas")
    page.wait_for_timeout(300); shot(page, "05-game-pre")
    box = page.locator("canvas").bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.8
    page.mouse.click(cx, cy)               # snap
    page.wait_for_timeout(900)
    page.mouse.move(cx, cy); page.mouse.down()
    page.mouse.move(cx - 10, cy + 60, steps=5)
    page.wait_for_timeout(100); shot(page, "06-game-aim")
    page.mouse.up(); page.wait_for_timeout(500); shot(page, "07-game-throw")
    phase = page.evaluate("window.__football.phase")
    print("phase after throw:", phase)
    page.click("text=Quit"); page.wait_for_selector("text=Play league game")

    page.click("nav >> text=Quest"); page.wait_for_selector(".quest-choices")
    page.locator(".quest-choices .btn").first.click(); page.wait_for_selector("text=Next question")
    shot(page, "08-quest")

    page.click("nav >> text=Market"); page.wait_for_selector("text=Speed Cleats")
    page.locator("button:has-text('Buy 60')").first.click(); page.wait_for_selector("text=Bought")
    shot(page, "09-market")

    # League game with forced score via the game's debug handle
    page.click("nav >> text=Play"); page.click("text=Play league game"); page.wait_for_selector("canvas")
    page.evaluate("Object.assign(window.__football, {our: 21, their: 10, phase: 'final'})")
    page.wait_for_timeout(200); shot(page, "10-game-final")
    page.mouse.click(cx, cy); page.wait_for_selector("table.standings")
    page.wait_for_selector("text=W 21-10")
    shot(page, "11-league")

    page.click("nav >> text=Home"); page.click("button[aria-label=Account]"); page.click("text=Log out")
    page.wait_for_selector("text=Enter as teacher")

    # Teacher
    page.click("text=Enter as teacher"); page.wait_for_selector("text=DEMO12")
    shot(page, "12-teacher")
    page.click("text=Demo Student"); page.wait_for_selector("text=self-reported")
    page.fill("input[name=mistakes]", "1"); page.select_option("select[name=kind]", "manzil"); page.fill("input[name=juz]", "30")
    page.click("text=Save reading"); page.wait_for_selector("text=+13 coins")
    shot(page, "13-teacher-report")
    page.click("nav >> text=Account"); page.click("text=Log out")

    # Parent
    page.click("text=Enter as parent"); page.wait_for_selector("text=My children")
    page.click("text=Demo Student"); page.wait_for_selector("text=Recent readings")
    shot(page, "14-parent-report")

    b.close()

print("JS errors:", errors or "none")
sys.exit(1 if errors else 0)
