/**
 * 커버 페이지 — 개발 전용(`npm run dev:client` 후 /cover.html). 배포 빌드에는 들어가지 않는다
 * (vite 입력은 index.html뿐).
 *
 * 세 장을 원본 크기 그대로, 그리고 포털 목록 크기(폭 200px) 썸네일로 나란히 보여 준다.
 * 썸네일은 일부러 브라우저 보간으로 줄인다 — 포털이 실제로 그렇게 줄이기 때문이다.
 * "저장" 또는 ?save=1 → 개발 서버의 /__save로 PNG를 보내 marketing/에 쓴다.
 */
import { COVERS } from './layouts';
import { renderCover } from './scene';

const root = document.getElementById('covers');
const status = document.getElementById('status');
if (!root || !status) throw new Error('cover.html 구조가 바뀌었다');

const save = async (canvas: HTMLCanvasElement, name: string): Promise<string> => {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error(`${name}: PNG로 굽지 못했다`);
  const res = await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob });
  if (!res.ok) throw new Error(`${name}: 저장 실패 ${res.status}`);
  return `${name} ${canvas.width}×${canvas.height} ${(blob.size / 1024).toFixed(0)}KB`;
};

const rendered = COVERS.map((L) => {
  const canvas = renderCover(L);
  const box = document.createElement('section');
  const thumb = document.createElement('img');
  thumb.src = canvas.toDataURL('image/png');
  thumb.className = 'thumb';
  const label = document.createElement('h2');
  label.textContent = `${L.name} — 아트 1칸 = ${L.P}px`;
  canvas.className = 'full';
  box.append(label, thumb, canvas);
  root.append(box);
  return { canvas, name: L.name };
});

const saveAll = async (): Promise<void> => {
  status.textContent = '저장 중…';
  try {
    const lines = await Promise.all(rendered.map((r) => save(r.canvas, r.name)));
    status.textContent = `저장됨: ${lines.join(' · ')}`;
  } catch (e) {
    status.textContent = String(e);
  }
};
document.getElementById('save')?.addEventListener('click', () => void saveAll());
if (new URLSearchParams(location.search).get('save') === '1') void saveAll();
