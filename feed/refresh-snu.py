"""Read-only refresh of the public SNU regular-semester course export."""
import argparse
import json
import os
import re
import tempfile
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import xlrd

def export_latest(path):
    from playwright.sync_api import sync_playwright
    now = datetime.now(ZoneInfo('Asia/Seoul'))
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.getenv('CHROME_CHANNEL') or None)
        page = browser.new_page()
        page.goto('https://sugang.snu.ac.kr/', wait_until='domcontentloaded')
        page.locator('.total-filter-btn:visible').click(timeout=90000)
        page.locator('.view-last-semester-btn:visible').click()
        page.locator('#hSrchOpenSchyy option').first.wait_for(state='attached')
        years = page.locator('#hSrchOpenSchyy option').all_text_contents()
        for year in sorted((int(y) for y in years if y.strip().isdigit()), reverse=True)[:2]:
            if page.locator('#hSrchOpenSchyy').input_value()!=str(year):
                page.locator('#hSrchOpenSchyy').select_option(label=str(year))
            page.wait_for_function("document.querySelector('#hSrchOpenShtm')?.options.length > 0")
            for semester in (2,1):
                # Past-term filters can list an entire year before a later term opens.
                if year*2+semester > (now.year+int(now.month>=9))*2+(2 if 3<=now.month<=8 else 1):
                    continue
                term = f'{semester}학기'
                if not page.locator('#hSrchOpenShtm option').filter(has_text=term).count():
                    continue
                page.locator('#hSrchOpenShtm').select_option(label=term)
                page.locator('.filter-submit-btn:visible').click()
                page.wait_for_load_state('domcontentloaded')
                page.locator('text=/[0-9,]+건의 교과목이 검색되었습니다/').first.wait_for(timeout=60000)
                if page.locator('.course-info-item').count():
                    with page.expect_download(timeout=120000) as event:
                        page.get_by_text('엑셀저장',exact=True).filter(visible=True).first.click()
                    event.value.save_as(path)
                    return year, term
                page.locator('.total-filter-btn:visible').click()
                if not page.locator('#hSrchOpenShtm').is_visible():
                    page.locator('.view-last-semester-btn:visible').click()
        raise RuntimeError('공식 편람에서 정규학기 개설 목록을 확인하지 못했습니다.')

def convert(path):
    sheet = xlrd.open_workbook(str(path)).sheet_by_index(0)
    term = re.search(r'년도\s*:\s*(\d{4})학년도,\s*학기\s*:\s*([12]학기)', sheet.cell_value(1,0))
    if not term:
        raise ValueError('학기 표기 변경')
    headers = sheet.row_values(2)
    rows = []
    for i in range(3, sheet.nrows):
        r = dict(zip(headers,sheet.row_values(i)))
        if r['이수과정']!='학사' or r['개설상태']!='설강':
            continue
        capacity = re.match(r'^(\d+)(?:\s*\(\d+\))?$',str(r['정원']).strip())
        n = str(r['수강신청인원']).strip()
        rows.append(dict(code=r['교과목번호'],section=r['강좌번호'],title=r['교과목명'],department=r['개설학과'],
                         kind=r['교과구분'],hours=float(r['학점']),when=r['수업교시'],instructor=r['주담당교수'],
                         capacity=int(capacity[1]) if capacity else None,enrolled=int(n) if n.isdigit() else None,
                         language=r['강의언어'],note=r['비고']))
    if not rows or not any(r['department']=='경영학과' for r in rows):
        raise ValueError('경영학과 분반이 없어 기존 편람을 유지합니다.')
    keys=Counter((r['code'],r['section']) for r in rows)
    if max(keys.values())>1:
        raise ValueError('중복 분반 식별자')
    return dict(year=int(term[1]),season=term[2],at=datetime.now(ZoneInfo('Asia/Seoul')).isoformat(timespec='seconds'),
                source='https://sugang.snu.ac.kr/',sourceRows=sheet.nrows-3,rows=rows)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        path=args.source or Path(tmp)/'course.xls'
        requested=None if args.source else export_latest(path)
        catalog=convert(path)
        if requested and requested!=(catalog['year'],catalog['season']):
            raise RuntimeError('요청 학기와 편람 표제가 다릅니다.')
        args.out.write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':')))
        print(catalog['year'],catalog['season'],catalog['sourceRows'],len(catalog['rows']))
