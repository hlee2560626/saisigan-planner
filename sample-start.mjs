const start = document.querySelector('#startSample');
const input = document.querySelector('#kaistFile');

if (start && input) {
  const videoExample = new URLSearchParams(location.search).get('demo') === 'yonsei';
  const school = videoExample ? '연세대' : '서울대';
  const filename = videoExample ? 'yonsei-history-sample.txt' : 'snu-sample.txt';
  const label = videoExample ? '연세대_사학과_가상성적표.txt' : '서울대_경영학과_가상성적표.txt';
  start.textContent = school + ' 예시로 체험하기';
  start.addEventListener('click', async () => {
    start.disabled = true;
    const previous = input.files[0];
    try {
      const response = await fetch(new URL(filename, import.meta.url));
      if (!response.ok) throw new Error();
      const file = new File([await response.blob()], label, { type: 'text/plain' });
      if (input.files[0] !== previous) return;
      if(!programsReady)await new Promise(resolve=>window.addEventListener('school-directory-ready',resolve,{once:true}));
      const path=['한국 대학','서울',videoExample?'연세대학교':'서울대학교',videoExample?'사학과':'경영학과'];
      document.querySelector('#schoolKinds input[value=all]').checked=true;
      for(const [index,value] of path.entries()){treeInputs[index].value=value;changeTree(index)}
      document.querySelector('[name=historyMode][value=file]').click();
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      document.querySelector('#status').textContent = school + ' 예시를 불러오지 못했어요. 다시 눌러 주세요.';
    } finally {
      start.disabled = false;
    }
  });
}
