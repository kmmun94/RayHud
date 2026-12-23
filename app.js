const countEl = document.getElementById('count');
const infoEl = document.getElementById('info');
const plusEl = document.getElementById('plus');
let count = 0;
let lastKey = '없음';

function render() {
  countEl.textContent = count;
  infoEl.textContent = `화면 ${innerWidth}×${innerHeight} · 마지막 입력 ${lastKey}`;
}

document.getElementById('minus').addEventListener('click', () => { count--; render(); });
plusEl.addEventListener('click', () => { count++; render(); });
document.getElementById('reset').addEventListener('click', () => { count = 0; render(); });

// 밴드 입력은 방향키와 Enter. 버튼 이동과 누르기는 브라우저 담당, 여기서는 표시만
addEventListener('keydown', (e) => { lastKey = e.key; render(); });
addEventListener('resize', render);

plusEl.focus();
render();
