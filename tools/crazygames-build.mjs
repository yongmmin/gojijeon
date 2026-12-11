/**
 * CrazyGames 업로드용 빌드.
 *
 *   node tools/crazygames-build.mjs                          # 혼자 하기만(서버 없음)
 *   VITE_SERVER_URL=wss://play.example.com/ws node tools/crazygames-build.mjs   # 같이 하기 포함
 *
 * 결과: release/crazygames/ (업로드할 폴더)와 release/hold-the-hill-crazygames-<커밋>.zip
 *
 * 포털 한도를 넘기면 실패로 끝낸다. 업로드해 놓고 심사에서 반려되는 것보다
 * 여기서 멈추는 편이 싸다. 한도: https://docs.crazygames.com/requirements/technical/
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'release/crazygames');
const LIMITS = {
  totalBytes: 250 * 1024 * 1024,
  files: 1500,
  /** 첫 다운로드 상한. SDK가 있으면 첫 gameplayStart까지 받은 양으로 재지만, 여기선 전체로 본다. */
  initialBytes: 50 * 1024 * 1024,
  /** 모바일 홈 노출 조건. 넘겨도 실패는 아니고 경고만 한다. */
  mobileHomeBytes: 20 * 1024 * 1024,
};

const run = (cmd, args, env = {}, cwd = ROOT) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

rmSync(join(ROOT, 'release'), { recursive: true, force: true });
run('npm', ['run', 'build:shared']);
// vite는 index.html이 있는 클라 패키지에서 돌아야 한다.
// 하위 폴더 없이 한 겹으로 낸다. 포털 업로드는 zip을 받지 않고 파일을 직접 넣어야 하는데,
// 파일 고르기 창은 폴더 경로를 버린다 — assets/ 밑에 두면 index.html이 스크립트를 못 찾는다.
run('npx', ['vite', 'build', '--outDir', OUT, '--emptyOutDir', '--assetsDir', '.'], { VITE_PLATFORM: 'crazygames' }, join(ROOT, 'packages/client'));

const files = walk(OUT);
const total = files.reduce((s, f) => s + statSync(f).size, 0);
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)}MB`;
console.log(`\n파일 ${files.length}개 · 합계 ${mb(total)}`);
console.log(`서버 주소: ${process.env.VITE_SERVER_URL || '(없음 — 같이 하기 숨김)'}`);

const problems = [];
if (files.length > LIMITS.files) problems.push(`파일 수 ${files.length} > ${LIMITS.files}`);
if (total > LIMITS.totalBytes) problems.push(`합계 ${mb(total)} > ${mb(LIMITS.totalBytes)}`);
if (total > LIMITS.initialBytes) problems.push(`첫 다운로드 ${mb(total)} > ${mb(LIMITS.initialBytes)}`);
// 절대 경로(/assets/…)는 포털의 하위 경로에서 못 찾는다(vite base: './').
const html = files.find((f) => f.endsWith('index.html'));
if (!html) problems.push('index.html이 없다');
else if (/(?:src|href)="\/(?!\/)/.test(execFileSync('cat', [html], { encoding: 'utf8' }))) {
  problems.push('index.html에 절대 경로가 있다');
}
if (problems.length) {
  console.error(`\n포털 한도 위반:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
if (total > LIMITS.mobileHomeBytes) console.warn(`경고: ${mb(total)} > ${mb(LIMITS.mobileHomeBytes)} — 모바일 홈 노출 조건을 넘는다`);

const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const zip = join(ROOT, `release/hold-the-hill-crazygames-${sha}.zip`);
// 폴더째가 아니라 내용물을 zip 최상위에 둔다 — index.html이 루트에 있어야 한다.
execFileSync('zip', ['-qr', zip, '.'], { cwd: OUT });
console.log(`\n업로드할 것: ${relative(ROOT, zip)} (또는 폴더 ${relative(ROOT, OUT)})`);
