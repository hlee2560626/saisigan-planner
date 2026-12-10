const start = document.querySelector('#startSample');
const input = document.querySelector('#kaistFile');

if (start && input) {
  start.addEventListener('click', async () => {
    start.disabled = true;
    const previous = input.files[0];
    try {
      const response = await fetch(new URL('./snu-sample.txt', import.meta.url));
      if (!response.ok) throw new Error();
      const file = new File([await response.blob()], '서울대_경영학과_가상성적표.txt', { type: 'text/plain' });
      if (input.files[0] !== previous) return;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      document.querySelector('#status').textContent = '서울대 예시를 불러오지 못했어요. 다시 눌러 주세요.';
    } finally {
      start.disabled = false;
    }
  });
}
