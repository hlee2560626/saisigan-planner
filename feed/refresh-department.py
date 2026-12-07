"""Collect a term-scoped public catalog. Never infer seats from a course count."""
import argparse
import json
import os
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import requests

now = datetime.now(ZoneInfo("Asia/Seoul"))
stamp = now.isoformat(timespec="seconds")
year, month = now.year, now.month
current = (year - int(month < 3), 2 if month < 3 or month >= 9 else 1)
upcoming = (current[0] + int(current[1] == 2), 3 - current[1])
def label(y, t):
    return f"{y}년 {t}학기"

def cau():
    base = "https://mportal2.cau.ac.kr/std/usk/sUskSif004/"
    session = requests.Session()
    def get(action, field, **params):
        response = session.post(base+action+".ajax", json=params, timeout=15)
        response.raise_for_status()
        value = response.json()
        if value.get("msgCode") != "success":
            raise ValueError("공개 편람 조회 실패")
        return value[field]
    college = next(r["deptcd"] for r in get("selectParam","selectColg",course="3",campfg="1",gb="3") if r.get("deptkornm") == "College of Social Sciences")
    rows = []
    for y,t in (current,upcoming):
        query = dict(course="3",campfg="1",colgcd=college,year=str(y),shtm=str(t))
        depts = get("selectSust","selectSust",gb="3",**query)
        for dept in depts:
            if dept.get("deptkornm") != "Department of Psychology":
                continue
            raw = get("selectSbjt","selectSust",sust=dept["deptcd"],search_gb="ELSE",engnm="",day="",time="",**query)
            for r in raw:
                if (r.get("sust"),r.get("shtm"),r.get("campcd"),r.get("sustnm")) != (dept["deptcd"],str(t),"1","Department of Psychology") or r.get("clsefg")=="Y":
                    continue
                if not r.get("sbjtno") or not r.get("clssno") or not r.get("ltbdrm"):
                    continue
                rows.append(dict(term=label(y,t),major="Department of Psychology",campus="서울",title=r["clssnm"],code=r["sbjtno"],section=r["clssno"],hours=r["pnt"],when=r["ltbdrm"],category=r["pobtnm"],instructor=r.get("profnm"),target=r.get("remk") or "",source=base+"index.do"))
    return rows, []

def pusan():
    from playwright.sync_api import sync_playwright
    source="https://onestop.pusan.ac.kr/page?menuCD=000000000000335"
    seed=json.loads(Path("course-catalogs/pusan.ac.kr.json").read_text())["rows"]
    # Match exact course identities against the published department catalog.
    names={}
    for r in seed:
        if r["major"]=="기계공학부" and r["code"].startswith("DM"):
            names.setdefault(r["title"],set()).add(r["code"])
    priority=["신재생에너지공학","에너지반도체공학"]
    rows,observations=[],[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel=os.getenv("CHROME_CHANNEL") or None)
        page=browser.new_page()
        page.goto(source,wait_until="commit",timeout=60000)
        page.wait_for_function("typeof gfn_ajax_request==='function' && scwin.menuInfo?.MENU_CD",timeout=90000)
        def read(action,params):
            return page.evaluate("""([action,params])=>Promise.race([new Promise(resolve=>gfn_ajax_request({url:'/ost/cls/atlectmanual/atlectmanual/'+action,reqData:params,success:d=>resolve(d)})),new Promise(r=>setTimeout(()=>r(null),9000))])""",[action,params])
        # Inspect the official year selector before probing a future year.
        page.wait_for_selector("#SCH_SYEAR option",state="attached",timeout=45000)
        years=page.locator("#SCH_SYEAR option").all_text_contents()
        for y,t in (current,upcoming):
            if str(y) not in years: continue
            args=dict(SCH_SYEAR=str(y),SCH_TERM_GCD=f"00{t}0")
            permission=read("selectPeronnellSearchPossFg",args) or {}
            for name in priority+sorted(set(names)-set(priority)):
                raw=read("selectAtlectManual_v2025",{**args,"SCH_SUBJ_NM":name,"SEARCH_GBN":"2","SCH_COURSE_COLL_GRAD_GCD":"0001","SCH_COLL_GRAD_GCD":"0001","pageSize":100})
                for r in raw or []:
                    if (str(r.get("SYEAR")),r.get("TERM_GCD"),r.get("SUBJ_NM"))!=(str(y),args["SCH_TERM_GCD"],name) or r.get("SUBJ_NO") not in names[name]:continue
                    section=r.get("CLASS_NO")
                    if not section or not r.get("TIMETABLE_SUMMARY_INFO"):continue
                    row=dict(term=label(y,t),major="기계공학부",title=name,code=r["SUBJ_NO"],section=section,hours=float(r["CRDT"]),when=re.sub(r"<br\s*/?>",", ",r["TIMETABLE_SUMMARY_INFO"],flags=re.I),instructor=r.get("PROF_NM"),category=r["SUBJ_GCD_NM"],note=r.get("REMARK") or "",source=source)
                    rows.append(row)
                    if permission.get("ALLOW_YN")!="Y" or row["category"] not in ("전공필수","전공선택"):continue
                    detail=read("selectAtlectManualPersonnel",r) or {}
                    counts=re.fullmatch(r"(\d+)\s*/\s*(\d+)",detail.get("주전공본교생교직이수자") or "")
                    if counts and detail.get("제한인원")==r.get("ALLOC_RCNT"):
                        observations.append({**{k:row[k] for k in ("term","major","title","code","section")},"group":"주전공","enrolled":int(counts[1]),"capacity":int(counts[2]),"at":stamp})
        browser.close()
    return rows,observations

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("school",choices=["cau","pusan"])
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    rows,obs=(cau if args.school=="cau" else pusan)()
    if not rows or (args.school=="pusan" and not obs):raise SystemExit("공식 분반 또는 좌석 검증 실패 · 기존 자료 보존")
    keys={(r["term"],r["code"],r["section"]) for r in rows}
    if len(keys)!=len(rows):
        # Public tables can repeat a section for each meeting/instructor. Avoid losing conflicts.
        distinct={json.dumps(r,ensure_ascii=False,sort_keys=True):r for r in rows}
        rows=list(distinct.values())
        if len(keys)!=len(rows):raise SystemExit("분반 중복 · 기존 자료 보존")
    args.output.write_text(json.dumps(dict(at=stamp,rows=rows,observations=obs),ensure_ascii=False))
    print(args.school,len(rows),"분반",len(obs),"주전공 여석")
