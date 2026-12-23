// CSP 안전 DOM 도우미 (인라인 스타일·innerHTML 미사용)

(globalThis.rayhudBuilds ??= new Set()).add(new URL(import.meta.url).searchParams.get('v')); // loop.js와 같은 버전 확인

export function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'on') {
        for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      } else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

// frame 안에서 글자를 바꿀 때 사용. textContent는 같은 값을 넣어도 레이아웃을 다시 계산하게 함
export function setText(node, value) {
  const text = String(value);
  if ((node.firstChild?.data ?? '') !== text) node.textContent = text;
}
