// 화면 목록. 시작 화면은 웹앱 + 묶음 3개로 고정하고, 새 화면은 묶음의 pages에만 추가.
// 메뉴에는 이름만 있으면 되므로 여기서 화면 파일을 불러오지 않음. id는 파일 이름과 같음(pages/<id>.js)

export const GROUPS = [
  {
    id: 'g-demo',
    title: '데모',
    pages: [
      { id: 'space', title: '공간 카드' },
      { id: 'cover', title: '광고 가리기' },
      { id: 'presets', title: '월드 프리셋' },
      { id: 'rhythm', title: '손목 리듬' },
      { id: 'height', title: '높이 재기' },
      { id: 'weather', title: '서울 날씨' },
      { id: 'snap', title: '순간 포착' },
    ],
  },
  {
    id: 'g-control',
    title: '조작',
    pages: [
      { id: 'nod', title: '고개 다이얼' },
      { id: 'alert', title: '고개 답장' },
      { id: 'twist', title: '손목 다이얼' },
      { id: 'pointer', title: '손목 포인터' },
      { id: 'glance', title: '곁눈 신호' },
      { id: 'headpick', title: '고개 고르기' },
    ],
  },
  {
    id: 'g-check',
    title: '점검',
    pages: [
      { id: 'calib', title: '센서 맞추기' },
      { id: 'dof', title: '3DoF 시험' },
      { id: 'perm', title: '권한 시험' },
      { id: 'check', title: '입력 확인' },
      { id: 'logs', title: '기록' },
      { id: 'update', title: '버전 확인' },
      { id: 'conn', title: '연결 시험' },
    ],
  },
];

const apps = { id: 'apps', title: '웹앱 모음' };
export const HOME = [apps, ...GROUPS]; // 위, 오른쪽, 아래, 왼쪽 순서
export const PAGES = [apps, ...GROUPS.flatMap((g) => g.pages)];
