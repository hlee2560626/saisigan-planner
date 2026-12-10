"""Read an allowlisted public department form for a waiting upload."""
import json
import os
import sys
from pathlib import Path
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

API = "https://saisigan-campus-api.timelysmile3.chatgpt.site/api/"


def api(route, body=None):
    request = Request(API + route, method="POST", data=json.dumps(body or {}).encode(),
                      headers={"Content-Type": "application/json", "X-Catalog-Worker": (os.environ.get("CATALOG_WORKER_TOKEN") or Path(os.environ["CATALOG_WORKER_TOKEN_FILE"]).read_text().strip())})
    with urlopen(request, timeout=25) as response:
        return json.load(response)


def select(page, index, label):
    box = page.get_by_role("combobox").nth(index)
    if box.input_value() != label:
        box.locator("../..").locator(".cl-combobox-button").click()
        page.get_by_role("option", name=label, exact=True).first.click(timeout=6000)
    if box.input_value() != label:
        raise ValueError("편람 선택값 확인 필요: " + label)


def read_term(page, job, year, semester):
    form = job["form"]
    page.goto(job["url"], wait_until="domcontentloaded", timeout=35000)
    box = page.get_by_role("spinbutton")
    page.get_by_text("키워드", exact=True).first.wait_for(timeout=35000)
    page.wait_for_function("document.querySelector('[role=spinbutton]')?.value?.length === 4")
    current = int(box.input_value())
    if abs(current-year) > 2:
        raise ValueError("편람 조회 연도 확인 필요")
    box.click()
    for _ in range(abs(current-year)):
        direction = "increase" if year > current else "decrease"
        page.locator(".cl-numbereditor-" + direction + ":visible").first.click()
    box.press("Enter")
    box.press("Tab")
    page.wait_for_timeout(800)
    term = page.get_by_role("combobox").nth(0)
    term.focus()
    term.press("Home")
    for _ in range((semester-1)*2):
        term.press("ArrowDown")
    term.press("Tab")
    page.wait_for_timeout(1000)
    if term.input_value() != f"{semester}학기":
        raise ValueError("편람 학기 확인 필요")
    select(page, 1, form["division"])
    page.wait_for_timeout(2400)
    select(page, 2, form["college"])
    page.wait_for_timeout(1000)
    select(page, 3, form["department"])
    page.wait_for_timeout(1000)
    with page.expect_response(lambda r: r.url.split("?")[0].endswith("/"+form["response"]), timeout=25000) as pending:
        page.get_by_text("조회", exact=True).first.click()
    raw = pending.value.json()[form["dataset"]]
    rows = []
    for item in raw:
        row = {k: item.get(v) for k, v in form["fields"].items()}
        if row.pop("term") != f"{year}-{semester}학기" or row.pop("department") != form["departmentValue"]:
            continue
        if str(row.pop("cancelled")) != "0" or not all(row[k] for k in ("code","section","title","when")):
            continue
        rows.append(dict(row, year=year, season=f"{semester}학기", department=job["major"], departmentQuery=True,
                         url=job["url"], asOf=datetime.now(timezone.utc).isoformat(timespec="seconds")))
    return rows


def collect(job):
    from playwright.sync_api import sync_playwright
    today = datetime.now(ZoneInfo("Asia/Seoul"))
    year = today.year - int(today.month < 3)
    semester = 1 if 3 <= today.month < 9 else 2
    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel="chrome")
        page = browser.new_page(locale="ko-KR")
        page.on("dialog", lambda dialog: dialog.dismiss())
        if not job.get("form"):
            from public_tables import guide, timetable
            rows, rules = [], []
            try:
                rows = timetable(page, job, year, semester)
            except Exception as error:
                print("timetable",str(error)[:300],flush=True)
            try:
                rules = guide(page, job)
            except Exception as error:
                print("guide",type(error).__name__,flush=True)
            if not rows:
                try:rows=timetable(page,job,year,semester)
                except Exception as error:print("timetable retry",str(error)[:300],flush=True)
            return {"state":"ready" if rows or rules else "failed","rows":rows,"handbook":rules}
        for y, s in [(year + int(semester == 2), 3-semester), (year, semester)]:
            try:
                rows = read_term(page, job, y, s)
                if rows:
                    return {"state": "ready", "rows": rows}
            except Exception as error:
                print(y, s, type(error).__name__, str(error)[:180], flush=True)
    return {"state": "failed", "rows": []}


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "claim":
        job = api("catalog-claim", {"id":os.environ["CATALOG_REQUEST_ID"]})["job"]
        if job:
            Path(sys.argv[2]).write_text(json.dumps(job))
        sys.exit(0)
    job = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)==2 else api("catalog-claim", {"id":os.environ["CATALOG_REQUEST_ID"]})["job"]
    if job:
        try:
            result = collect(job)
        except Exception as error:
            print(type(error).__name__)
            result = {"state":"failed","rows":[]}
        if not api("catalog-finish", {"id":job["id"],"lease":job["lease"],"result":result})["accepted"]:
            raise RuntimeError("조회 작업 유효기간 만료")
        print(result["state"], len(result["rows"]), "rules", len(result.get("handbook", [])))
