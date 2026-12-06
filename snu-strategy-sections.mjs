// Official SNU course search, 2026-2 regular semester, observed 2026-12-06.
export const strategySections=[
 {"section": "001", "instructor": "조승아", "when": "수(09:30~12:20)", "applied": 37, "capacity": 50, "enrolled": 39, "foreign": true},
 {"section": "002", "room":"58-119", "areas":["영어강의"], "instructor": "조승아", "when": "수(14:00~16:50)", "applied": 39, "capacity": 50, "enrolled": 39, "foreign": true},
 {"section": "003", "instructor": "강효석", "when": "목(09:30~12:20)", "applied": 44, "capacity": 50, "enrolled": 44, "foreign": true},
 {"section": "004", "room":"58-324", "areas":["영어강의"], "instructor": "KARR ANGELA", "when": "수(14:00~16:50)", "applied": 48, "capacity": 50, "enrolled": 48, "foreign": true},
 {"section": "005", "instructor": "이수진", "when": "월(10:00~12:50)", "applied": 45, "capacity": 50, "enrolled": 45, "foreign": false},
 {"section": "006", "instructor": "김장운", "when": "목(14:00~16:50)", "applied": 45, "capacity": 50, "enrolled": 46, "foreign": true},
 {"section": "007", "instructor": "전인재", "when": "수(12:00~14:50)", "applied": 28, "capacity": 50, "enrolled": 28, "foreign": false},
].map(r=>({...r,year:2026,season:'2학기',code:'251.424',title:'경영전략',category:'전공필수',hours:3,
 url:'https://sugang.snu.ac.kr/'}));
