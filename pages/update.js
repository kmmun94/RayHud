import { el } from './dom.js?v=12-23-1741';

export default {
  id: 'update',
  title: '버전 확인',
  className: 'stack',
  mount(root, ctx) {
    const running = new URL(import.meta.url).searchParams.get('v') || '개발';
    const deployed = el('p');
    const status = el('p', { role: 'status' });
    const retry = el('button', { type: 'button', on: { click: ctx.checkUpdate } });
    root.append(
      el('h1', { text: '버전 확인' }),
      el('p', { text: '현재 버전  ' + running }), deployed, status, retry,
    );
    return {
      enter() {
        ctx.checkUpdate();
        retry.focus();
      },
      render(message, next = '확인 불가', busy = false) {
        deployed.textContent = '배포 버전  ' + next;
        status.textContent = message;
        retry.setAttribute('aria-disabled', String(busy));
        retry.textContent = busy ? '잠시만 기다리세요' : '다시 확인';
      },
    };
  },
};
