/**
 * 번역 누락 검사.
 *
 * 주석이 아닌 한글 문자열 리터럴이 사전과 레지스트리 밖에 남아 있으면 실패한다.
 * 화면에 나가는 문장을 t()를 거치지 않고 하드코딩하면 영어 사용자에게 한국어가
 * 그대로 보이는데, 타입으로는 잡히지 않아서 이 검사가 있다.
 *
 * 허용하는 곳
 *  - i18n/ko.ts — 한국어 사전 그 자체.
 *  - `ko:` 속성의 값 — 레지스트리의 `name: { ko: '곡괭이', en: 'Pickaxe' }`.
 *
 * 정규식이 아니라 TypeScript 파서로 읽는다. 주석 안의 따옴표나 템플릿 리터럴
 * 조각을 정규식으로 가르다가 오탐·누락이 나는 것을 피하려고.
 *
 * 제외: packages/shared/src/config/balance.ts — 사람에게 보이는 문장이 없다(숫자뿐).
 * 제외: packages/client/src/dev/ — 개발 전용 페이지(모션 시트·커버·촬영). 배포 빌드에 안 들어간다.
 *
 *   npm run i18ncheck
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

const ROOT = new URL('..', import.meta.url).pathname;
const SCAN = ['packages/client/src', 'packages/shared/src', 'packages/server/src'];
const EXCLUDE = [
  'packages/shared/src/config/balance.ts',
  'packages/client/src/dev/',
  'packages/client/src/i18n/ko.ts',
];
const HANGUL = /[가-힣]/;

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return path.endsWith('.ts') && !path.endsWith('.d.ts') ? [path] : [];
  });

/** `ko: '...'` 꼴이면 레지스트리의 한국어 칸이다. */
const isKoValue = (node) =>
  ts.isPropertyAssignment(holder(node)) &&
  holder(node).initializer === holderValue(node) &&
  holder(node).name.getText() === 'ko';

/** `ko: ['..', '..']`처럼 배열에 담긴 경우(봇 이름 목록)도 같은 한국어 칸으로 본다. */
const holderValue = (node) => (ts.isArrayLiteralExpression(node.parent) ? node.parent : node);
const holder = (node) => holderValue(node).parent;

const problems = [];
for (const base of SCAN) {
  for (const file of walk(join(ROOT, base))) {
    const rel = relative(ROOT, file).split(sep).join('/');
    if (EXCLUDE.some((ex) => rel.startsWith(ex))) continue;
    const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      const isText =
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node);
      if (isText && HANGUL.test(node.text) && !isKoValue(node)) {
        const { line } = src.getLineAndCharacterOfPosition(node.getStart());
        problems.push(`${rel}:${line + 1}  ${JSON.stringify(node.text)}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(src);
  }
}

if (problems.length > 0) {
  console.error(`번역되지 않은 한글 문자열 ${problems.length}개 — t() 사전이나 레지스트리의 { ko, en }으로 옮기세요.\n`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log('i18ncheck: 남은 한글 문자열 없음');
