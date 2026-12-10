"""Read labeled public timetable forms and cohort/college tables in official PDFs."""
import re
from urllib.parse import urlparse, urljoin
import pymupdf

def compact(value):
    return re.sub(r'\s+', '', value or '')

def supported_url(url, domain):
    parsed = urlparse(url)
    return parsed.scheme == 'https' and parsed.hostname and (parsed.hostname == domain or parsed.hostname.endswith('.' + domain))

def credit_rules(data, job, url):
    year, major = str(job['year']), job['major']
    with pymupdf.open(stream=data, filetype='pdf') as doc:
        if len(doc)>150 or '졸업가이드' not in compact(doc[0].get_text()):
            return []
        colleges, candidates = set(), []
        for index, page in enumerate(doc):
            content = compact(page.get_text())
            scope = re.findall(r'(20\d\d)~(20\d\d)', content)
            cohort = any(int(lo)<=int(year)<=int(hi) for lo,hi in scope)
            if major not in content and not (cohort and '전공심화' in content):
                continue
            for table in page.find_tables().tables:
                rows = [[compact(v) for v in r] for r in table.extract()]
                if not rows: continue
                if rows[0][0]=='대학' and '학과' in rows[0][1]:
                    for row in rows[1:]:
                        if major in re.split(r'[,，]',row[1]) and row[0]:
                            colleges.add(row[0].removesuffix('대학')+'대학')
                # Require the cohort heading immediately above the credit table.
                prefix=compact(page.get_textbox((0,0,page.rect.width,table.bbox[1])))
                bounds=re.search(r'학번(?:이후)?\(?(20\d\d)~(20\d\d)',prefix)
                if bounds and int(bounds[1])<=int(year)<=int(bounds[2]) and '졸업학점' in rows[0]:
                    candidates.append((index,rows))
    if len(colleges)!=1:return []
    college=colleges.pop()
    for index,rows in candidates:
        entries=[r for r in rows[3:] if r[0]==college and not r[1]]
        if len(entries)!=1:continue
        row=entries[0];groups=rows[0];headers=rows[1]
        specs=[('교양','계','교양'),('전공','핵심','핵심전공'),('전공','심화','심화전공'),('전공','계','전공')]
        values={}
        for group,sub,name in specs:
            if group not in groups:break
            start=groups.index(group);end=next((i for i in range(start+1,len(groups)) if groups[i]),len(groups))
            cols=[i for i in range(start,end) if headers[i]==sub]
            if len(cols)==1 and row[cols[0]].isdigit():values[name]=int(row[cols[0]])
        total=row[groups.index('졸업학점')]
        if not total.isdigit() or len(values)!=4 or values['전공']!=values['핵심전공']+values['심화전공']:continue
        values['총학점']=int(total)
        rules=[dict(name=k,goal=v,unit='학점',url=f'{url}#page={index+1}',evidence=f'{year}학번 · {major} · {college} · {k} {v}학점') for k,v in values.items()]
        if '전공심화' in headers and '부전공' in headers and '복수전공' in headers:
            start=headers.index('전공심화');end=headers.index('부전공')
            extra=[i for i in range(start,end) if rows[2][i]=='계' and row[i].isdigit()]
            if len(extra)==1:
                rules.append(dict(name='전공 이수경로 확인',goal=1,unit='조건',url=f'{url}#page={index+1}',evidence=f'{college} · 부전공·복수전공·교직 미이수 시 전공심화과정 추가 {row[extra[0]]}학점 · 개인 이수경로 확인 필요'))
        return rules
    return []

def academic_notices(page,job):
    domain=job['domain']
    page.goto('https://www.'+domain+'/',wait_until='domcontentloaded',timeout=18000)
    # Navigation menus can be collapsed on the university home page.
    board=page.locator('a[href]').filter(has_text=re.compile(r'^\s*(?:학사공지(?:사항)?|공지사항)\s*$')).first
    board.wait_for(state='attached',timeout=10000)
    url=board.evaluate('(a)=>a.href')
    if not supported_url(url,domain):return []
    page.goto(url,wait_until='domcontentloaded',timeout=18000)
    forms=page.locator('form[action]').filter(has=page.locator('select')).all()
    for form in forms:
        field=form.locator('input[type=text][name]').first
        subject=form.locator('option').filter(has_text=re.compile('^제목$')).first
        if not field.count() or not subject.count():continue
        action=form.evaluate('(f)=>f.action')
        if not supported_url(action,domain):continue
        params={field.get_attribute('name'):'졸업자가진단 서비스 오픈 안내',subject.locator('..').get_attribute('name'):subject.get_attribute('value')}
        if form.get_attribute('method').lower()=='post':
            res=page.request.post(action,form=params,timeout=18000)
        else:res=page.request.get(action,params=params,timeout=18000)
        if not res.ok:continue
        from html.parser import HTMLParser
        class Notices(HTMLParser):
            def __init__(self):
                super().__init__();self.href=None;self.parts=[];self.links=[]
            def handle_starttag(self,tag,attrs):
                if tag=='a':self.href=dict(attrs).get('href');self.parts=[]
            def handle_data(self,value):
                if self.href:self.parts.append(value)
            def handle_endtag(self,tag):
                if tag=='a' and self.href:
                    title=compact(''.join(self.parts));u=urljoin(action,self.href)
                    if job['year']+'학년도' in title and '졸업' in title and supported_url(u,domain):self.links.append(u)
                    self.href=None
        parser=Notices();parser.feed(res.text())
        return list(dict.fromkeys(parser.links))[:3]
    return []

def guide(page,job):
    def notices():
        yield from job['notices']
        yield from academic_notices(page,job)
    seen=set()
    for notice in notices():
        if notice in seen:continue
        seen.add(notice)
        print('official graduation notice',notice,flush=True)
        try:
            page.goto(notice,wait_until='domcontentloaded',timeout=12000)
            for a in page.locator('a[href]').filter(has_text=re.compile(job['year']+r'.*졸업\s*가이드.*\.pdf',re.I)).all():
                url=a.evaluate('(a)=>a.href')
                if not supported_url(url,job['domain']):continue
                res=page.request.get(url,timeout=16000,max_redirects=0)
                if res.ok and int(res.headers.get('content-length',0))<6000000:
                    data=res.body()
                    if data.startswith(b'%PDF') and len(data)<6000000:
                        rules=credit_rules(data,job,url)
                        if rules:return rules
        except Exception as e:print('graduation guide',type(e).__name__,flush=True)
    return []

def timetable(page,job,year,semester):
    page.goto(job['url'],wait_until='domcontentloaded',timeout=30000)
    def field(label,kind):
        return page.locator('td').filter(has=page.get_by_text(label,exact=True)).locator('xpath=following-sibling::td['+kind+'][1]').locator(kind).first
    yy=field('학년도','input');sem=field('학기','select');dept=field('개설학과전공','select')
    sem.locator('option').filter(has_text=f'{semester}학기').first.wait_for(state='attached',timeout=20000)
    page.wait_for_load_state('networkidle',timeout=15000)
    if yy.input_value()!=str(year):
        yy.fill(str(year));yy.press('Tab');page.wait_for_load_state('networkidle',timeout=15000)
    sem.select_option(label=f'{semester}학기',timeout=12000)
    option=dept.locator('option').filter(has_text=re.compile(r'^(?:\[대학\])?'+re.escape(job['major'])+'$')).first
    option.wait_for(state='attached',timeout=22000)
    dept.select_option(option.get_attribute('value'))
    page.wait_for_load_state('networkidle',timeout=15000)
    page.get_by_role('button',name='조회',exact=True).click()
    page.locator('tr').filter(has=page.get_by_text(job['major'],exact=True)).first.wait_for(timeout=18000)
    if yy.input_value()!=str(year) or sem.locator('option:checked').inner_text()!=f'{semester}학기':return []
    matrix=page.locator('tr').evaluate_all('(rs)=>rs.map(r=>Array.from(r.cells,c=>c.innerText.trim()))')
    headers=next(r for r in matrix if {'개설학과전공','학수번호','교과목명','분반','시간표'}.issubset(r))
    rows={}
    for cells in matrix:
        r=dict(zip(headers,cells))
        if len(cells)!=len(headers) or r['개설학과전공']!=job['major'] or not r['시간표'] or not r['분반'].isdigit():continue
        row=dict(department=job['major'],year=year,season=f'{semester}학기',title=r['교과목명'],section=r['분반'],code=r['학수번호'],category=r['이수구분'],hours=float(r['학점/이론/실습'].split('/')[0]),when=r['시간표'],instructor=r.get('담당교수',''),campus=r.get('캠퍼스',''),room=r.get('강의실',''),url=job['url'],departmentQuery=True)
        rows[(row['code'],row['section'])]=row
    return list(rows.values())
