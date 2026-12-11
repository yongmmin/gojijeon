import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 홍보물(커버·영상)이 저장되는 곳. 저장소에 함께 둔다 — 포털 제출물도 버전이 있다. */
const MARKETING_DIR = resolve(__dirname, '../../marketing');

/**
 * 개발 서버 전용: 브라우저에서 만든 파일(커버 PNG, 녹화 영상)을 marketing/에 쓴다.
 *
 * 커버와 영상은 게임의 도트 그림·실제 플레이로 브라우저 안에서 만든다. 노드에서
 * 캔버스를 그리려면 의존성(node-canvas 등)이 늘고, 게임과 같은 그리기 경로를 못 쓴다.
 * 배포 빌드에는 들어가지 않는다(apply: 'serve'). 파일 이름은 정해진 꼴만 받는다.
 */
const saveMarketing = (): Plugin => ({
  name: 'save-marketing',
  apply: 'serve',
  configureServer(server) {
    // 저장해 둔 것을 다시 읽는다(촬영 첫 프레임에 커버를 넣을 때). 루트 밖이라 따로 연다.
    server.middlewares.use('/__marketing', (req, res) => {
      const name = (req.url ?? '').replace(/^\//, '').split('?')[0];
      const file = resolve(MARKETING_DIR, name);
      if (!/^[a-z0-9-]+\.(png|webm|mp4)$/.test(name) || !existsSync(file)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.setHeader('Content-Type', name.endsWith('.png') ? 'image/png' : 'application/octet-stream');
      res.end(readFileSync(file));
    });
    server.middlewares.use('/__save', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+\.(png|webm|mp4)$/.test(name)) {
        res.statusCode = 400;
        res.end('bad request');
        return;
      }
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        mkdirSync(MARKETING_DIR, { recursive: true });
        writeFileSync(resolve(MARKETING_DIR, name), Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
});

export default defineConfig({
  // 서버가 이 결과물을 그대로 정적 서빙한다. 팀원은 URL 하나만 받으면 된다.
  // 상대 경로: 포털은 게임을 하위 경로에 올린다. 절대 경로(/assets/…)면 거기서 못 찾는다.
  base: './',
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  plugins: [saveMarketing()],
  server: {
    port: 5173,
    // 개발 중에는 Vite가 앞단, 게임 서버가 8080. 소켓만 프록시한다.
    proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } },
  },
});
