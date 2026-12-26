// 위치·마이크·카메라 실기 권한 시험 (버튼을 눌렀을 때만 요청)

import { el, setText } from './dom.js?v=12-26-1651';
import { IDLE, wake } from '../loop.js?v=12-26-1651';
import { log } from '../log.js?v=12-26-1651';

const GEO_TIMEOUT_MS = 10000;
const ASKING = '요청 중…';
const GEO_CODES = {
  1: 'PERMISSION_DENIED',
  2: 'POSITION_UNAVAILABLE',
  3: 'TIMEOUT',
};

function fmtTime(ms) {
  return new Date(ms || Date.now()).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

// 화면에는 이름과 할 일만. 브라우저가 준 문장은 기록에만 남김
// 오류 이름별 뜻과 할 일. 메타 문서의 권한·개발자 모드 조건 기준
const ERROR_HINTS = {
  NotAllowedError: '권한 거부. 안경 앱 메뉴 Permissions에서 허용',
  NotFoundError: '안경이 이 앱에 장치를 열어 주지 않음. 메타 본인 인증·시험 계정·개발자 모드 필요',
  NotReadableError: '다른 촬영·통화가 쓰는 중. 끝낸 뒤 다시',
  SecurityError: '보안 정책으로 막힘. HTTPS·권한 확인',
  AbortError: '요청이 중간에 끊김. 다시 시도',
  OverconstrainedError: '요청한 해상도·장치 조건을 맞출 수 없음',
  PERMISSION_DENIED: '위치 권한 거부. Permissions에서 위치 허용',
  POSITION_UNAVAILABLE: '위치를 못 받음. 폰 연결·폰 GPS 확인',
  TIMEOUT: '시간 안에 위치가 안 옴. 폰 연결·야외에서 다시',
};

function fmtError(err, fallback) {
  const name = err?.name || 'Error';
  const hint = ERROR_HINTS[name];
  return hint ? `${name}\n→ ${hint}` : `${name}: ${err?.message || fallback}`;
}

// 허용 상태와 앱에 보이는 장치 수. 권한을 허용했는데 장치가 0개면 개발자 모드 조건에 걸린 것으로 봄
async function deviceFacts(name, kind) {
  let allowed = '확인 못 함';
  let count = '?';
  try {
    const { state } = await navigator.permissions.query({ name });
    allowed = { granted: '허용', denied: '거부', prompt: '아직 안 물음' }[state] ?? state;
  } catch { /* 이 이름을 모르는 브라우저 */ }
  try {
    count = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === kind).length;
  } catch { /* 목록을 못 읽음 */ }
  const facts = `권한 ${allowed} · 장치 ${count}개`;
  log('권한', `${kind === 'videoinput' ? '카메라' : '마이크'} ${facts}`);
  return facts;
}

export default {
  className: 'perm-page',
  mount(root) {
    let geoRun = 0;
    let micRun = 0; // 요청 번호. 멈추거나 다시 누르면 늘려, 늦게 열린 앞 요청을 바로 닫음
    let camRun = 0;
    let micStream = null;
    let camStream = null;
    let audioCtx = null;
    let analyser = null;
    let samples = null;
    let camLabel = '';

    const badgeEl = el('span', { id: 'perm-badge', className: 'dof-badge', text: '대기' });

    // 카메라 미리보기
    const videoEl = el('video', { id: 'perm-video', playsinline: true, muted: true, autoplay: true });
    const camEmptyEl = el('p', { id: 'perm-cam-empty', className: 'perm-cam-empty', text: '카메라 버튼을 눌러 확인' });
    const camStateEl = el('p', { id: 'perm-cam-state', className: 'perm-sub', text: '대기' });
    const camBox = el('section', { className: 'perm-cam-box' },
      el('div', { className: 'perm-video-wrap' }, videoEl, camEmptyEl),
      el('div', { className: 'perm-cam-foot' },
        el('span', { className: 'perm-tag perm-tag-cam', text: '카메라' }),
        camStateEl,
      ),
    );

    // 위치 결과 카드
    const geoPrompt = '위치 버튼을 눌러 확인';
    const geoStateEl = el('p', { id: 'perm-geo-state', className: 'perm-val', text: geoPrompt });
    const geoCard = el('section', { className: 'perm-card perm-card-geo' },
      el('span', { className: 'perm-tag perm-tag-geo', text: '위치' }),
      geoStateEl,
    );

    // 마이크 결과 + 실시간 레벨 카드
    const micStateEl = el('p', { id: 'perm-mic-state', className: 'perm-val', text: '마이크 버튼을 눌러 확인' });
    const micPctEl = el('span', { id: 'perm-mic-pct', className: 'perm-pct', text: '0%' });
    const micFillEl = el('div', { id: 'perm-mic-fill', className: 'perm-mic-fill' });
    const micCard = el('section', { className: 'perm-card perm-card-mic' },
      el('div', { className: 'perm-mic-top' },
        el('span', { className: 'perm-tag perm-tag-mic', text: '마이크' }),
        micStateEl,
        micPctEl,
      ),
      el('div', { className: 'perm-mic-bar' }, micFillEl),
    );

    const TAGS = new Map();
    function setTone(node, tone, detail = '') {
      node.classList.toggle('is-ok', tone === 'ok');
      node.classList.toggle('is-err', tone === 'err');
      if (!tone) return;
      const result = `${TAGS.get(node)} ${tone === 'ok' ? '성공' : '실패'}`;
      // 위치는 좌표와 오류 원문을 기록하지 않음
      if (node === geoStateEl) log('권한', result);
      else log('권한', `${result} · ${node.textContent}${detail && ` · ${detail}`}`);
    }

    TAGS.set(geoStateEl, '위치').set(micStateEl, '마이크').set(camStateEl, '카메라');

    function updateBadge() {
      const active = [];
      if (micStream) active.push('마이크');
      if (camStream) active.push('카메라');
      badgeEl.textContent = active.length ? `${active.join(' · ')} 켜짐` : '대기';
      wake();
    }

    function closeStream(stream) {
      for (const t of stream?.getTracks() ?? []) {
        try { t.stop(); } catch { /* 이미 정지된 트랙 무시 */ }
      }
    }

    function stopMic() {
      micRun++;
      closeStream(micStream);
      micStream = null;
      if (audioCtx) {
        try { audioCtx.close().catch(() => {}); } catch { /* 이미 닫힌 컨텍스트는 거부, 옛 구현은 바로 오류 */ }
        audioCtx = null;
      }
      analyser = null;
      samples = null;
      micFillEl.style.transform = 'scaleX(0)';
      micPctEl.textContent = '0%';
      updateBadge();
    }

    function stopCam() {
      camRun++;
      closeStream(camStream);
      camStream = null;
      camLabel = '';
      try { videoEl.pause(); } catch { /* 무시 */ }
      videoEl.srcObject = null;
      camBox.classList.remove('is-failed');
      camEmptyEl.hidden = false;
      updateBadge();
    }

    function stopAll({ markStopped = false } = {}) {
      geoRun++;
      geoStateEl.textContent = geoPrompt;
      setTone(geoStateEl, null);
      const hadMic = Boolean(micStream);
      const hadCam = Boolean(camStream);
      stopMic();
      stopCam();
      for (const node of TAGS.keys()) {
        if (node.textContent.endsWith(ASKING)) node.textContent = '중지됨'; // 답이 와도 버리므로 기다리는 문구를 남기지 않음
      }
      if (markStopped) {
        if (hadMic) {
          micStateEl.textContent = '중지됨';
          setTone(micStateEl, null);
        }
        if (hadCam) {
          camStateEl.textContent = '중지됨';
          setTone(camStateEl, null);
        }
      }
    }

    function requestGeo() {
      if (!('geolocation' in navigator) || typeof navigator.geolocation?.getCurrentPosition !== 'function') {
        geoStateEl.textContent = '지원 안 함 (geolocation 없음)';
        setTone(geoStateEl, 'err');
        return;
      }
      const run = ++geoRun;
      geoStateEl.textContent = `위치 ${ASKING}`;
      setTone(geoStateEl, null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (run !== geoRun) return;
          const lat = pos.coords.latitude.toFixed(4);
          const lon = pos.coords.longitude.toFixed(4);
          const acc = Math.round(pos.coords.accuracy);
          geoStateEl.textContent = `${lat}, ${lon} · ±${acc}m (${fmtTime(pos.timestamp)})`;
          setTone(geoStateEl, 'ok');
        },
        (err) => {
          if (run !== geoRun) return;
          const codeName = GEO_CODES[err?.code] || 'ERROR';
          geoStateEl.textContent = fmtError({ name: codeName, message: err?.message }, '위치 확인 실패');
          setTone(geoStateEl, 'err');
        },
        { timeout: GEO_TIMEOUT_MS, maximumAge: 0 },
      );
    }

    async function requestMic() {
      stopMic();
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        micStateEl.textContent = '지원 안 함 (mediaDevices 없음)';
        setTone(micStateEl, 'err');
        return;
      }
      const run = micRun;
      micStateEl.textContent = `마이크 ${ASKING}`;
      setTone(micStateEl, null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (run !== micRun) return closeStream(stream);
        micStream = stream;
        const track = stream.getAudioTracks()[0];
        const label = track?.label || '기본 마이크';
        micStateEl.textContent = label;
        setTone(micStateEl, 'ok');

        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (typeof AudioCtor === 'function') {
          try {
            audioCtx = new AudioCtor();
            if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
            const src = audioCtx.createMediaStreamSource(stream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            samples = new Uint8Array(analyser.fftSize);
            src.connect(analyser);
          } catch {
            // 오디오 분석 초기화 실패 시에도 스트림 상태는 유지
          }
        }
        updateBadge();
      } catch (err) {
        const facts = await deviceFacts('microphone', 'audioinput');
        if (run !== micRun) return;
        micStateEl.textContent = `${fmtError(err, '마이크 열기 실패')}\n${facts}`;
        setTone(micStateEl, 'err', err?.message);
      }
    }

    async function requestCam() {
      stopCam();
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        camStateEl.textContent = '지원 안 함 (mediaDevices 없음)';
        setTone(camStateEl, 'err');
        return;
      }
      const run = camRun;
      camStateEl.textContent = `카메라 ${ASKING}`;
      setTone(camStateEl, null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (run !== camRun) return closeStream(stream);
        camStream = stream;
        const track = stream.getVideoTracks()[0];
        camLabel = track?.label || '기본 카메라';
        videoEl.srcObject = stream;
        camEmptyEl.hidden = true;
        videoEl.play?.().catch(() => {});
        camStateEl.textContent = camLabel;
        setTone(camStateEl, 'ok');
        updateBadge();
      } catch (err) {
        const facts = await deviceFacts('camera', 'videoinput');
        if (run !== camRun) return;
        camBox.classList.add('is-failed');
        camStateEl.textContent = `${fmtError(err, '카메라 열기 실패')}\n${facts}`;
        setTone(camStateEl, 'err', err?.message);
      }
    }

    const geoBtn = el('button', { id: 'perm-geo', type: 'button', text: '위치', on: { click: requestGeo } });
    const micBtn = el('button', { id: 'perm-mic', type: 'button', text: '마이크', on: { click: requestMic } });
    const camBtn = el('button', { id: 'perm-cam', type: 'button', text: '카메라', on: { click: requestCam } });
    const stopBtn = el('button', {
      id: 'perm-stop',
      type: 'button',
      text: '중지',
      on: { click: () => stopAll({ markStopped: true }) },
    });

    root.append(
      el('header', { className: 'dof-head' }, el('h1', { text: '권한 시험' }), badgeEl),
      camBox,
      geoCard,
      micCard,
      el('div', { className: 'buttons perm-actions' }, geoBtn, micBtn, camBtn, stopBtn),
    );

    return {
      enter(signal) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) stopAll();
        }, { signal });
        geoBtn.focus();
      },
      leave() {
        stopAll();
      },
      frame() {
        if (analyser && samples) {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i++) {
            const d = (samples[i] - 128) / 128;
            sum += d * d;
          }
          const rms = Math.sqrt(sum / samples.length);
          const norm = Math.min(1, rms * 3.5);
          micFillEl.style.transform = `scaleX(${norm.toFixed(3)})`;
          setText(micPctEl, `${Math.round(norm * 100)}%`);
        }

        if (camStream) {
          const track = camStream.getVideoTracks()[0];
          const s = track?.getSettings?.() || {};
          const w = videoEl.videoWidth || s.width || 0;
          const h = videoEl.videoHeight || s.height || 0;
          setText(camStateEl, w && h ? `${w}×${h} · ${camLabel}` : camLabel);
        }
        return analyser ? 0 : camStream ? 250 : IDLE;
      },
    };
  },
};
