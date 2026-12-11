/**
 * 도트 렌더의 순수 규칙.
 *
 * 그림이 맞는지는 눈으로 봐야 하지만, "어긋나면 반드시 보기 싫어지는 것"은 여기서 잡는다:
 * 팔레트 오타, 팀색 스왑이 얼굴까지 물들이는 것, 이름표가 머리에 박히는 것,
 * 주사율에 따라 걷는 속도가 달라지는 것.
 *
 * tsc가 내보낸 dist-ts를 읽는다 — `npm test -w @gojijeon/client`가 먼저 빌드한다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { SKIN_COUNT } from '@gojijeon/shared';
import { compose, fromRows, outline } from '../dist-ts/render/pixel/grid.js';
import { SKINS, skinOf, HEAD_W } from '../dist-ts/render/pixel/skins.js';
import { CHAR_H, CHAR_W, characterPalette, composeCharacter } from '../dist-ts/render/pixel/character.js';
import { MotionTracker, charFrame, facingLeft, overheadLayout, spawnLook } from '../dist-ts/render/pixel/charAnim.js';
import { WEAPON_PIXELS, weaponPalette } from '../dist-ts/render/pixel/weaponPixels.js';
import { CHAR_VIS, HIT_VIS, PIXEL, TEAM_COLORS, VIS } from '../dist-ts/render/visualConfig.js';
import { TILES, STRUCTURES } from '@gojijeon/shared';
import { CRACKS, E, N, S, W, TILE_ART, crackStage, openMask, tileTexture, variantOf } from '../dist-ts/render/pixel/tileArt.js';
import { STRUCTURE_ART, structureLook } from '../dist-ts/render/pixel/propPixels.js';
import { Shake, blastShake, outpostDeco } from '../dist-ts/render/pixel/fx.js';
import { isPixelText, textGrid } from '../dist-ts/render/pixel/pixelFont.js';
import { FX_VIS } from '../dist-ts/render/visualConfig.js';

const POSES = [0, 1, 2].flatMap((legs) => [0, 1].map((headDy) => ({ legs, headDy })));
const mask = (g) => g.px.map((c) => (c === null ? 0 : 1)).join('');

test('외형은 최소 6종이고, 머리 실루엣이 전부 서로 다르다', () => {
  assert.ok(SKINS.length >= 6, `외형이 ${SKINS.length}종뿐 — 사용자는 최소 6종을 요구했다`);
  const seen = new Map();
  for (let i = 0; i < SKINS.length; i++) {
    const m = mask(composeCharacter(i, TEAM_COLORS[0], POSES[0]));
    assert.ok(!seen.has(m), `${SKINS[i].name.en}의 실루엣이 ${seen.get(m)}와 똑같다 — 색만 다른 외형은 같은 팀 안에서 구분되지 않는다`);
    seen.set(m, SKINS[i].name.en);
  }
});

test('모든 외형·팀·자세 조합이 팔레트 오타 없이 조립되고 크기가 같다', () => {
  for (let s = 0; s < SKINS.length; s++) {
    for (const row of SKINS[s].head) assert.equal(row.length, HEAD_W, `${SKINS[s].name.en} 머리 행 "${row}"의 폭`);
    for (const team of TEAM_COLORS) {
      for (const pose of POSES) {
        const g = composeCharacter(s, team, pose);
        // 크기가 외형마다 다르면 이름표 높이가 사람마다 출렁인다.
        assert.equal(g.w, CHAR_W);
        assert.equal(g.h, CHAR_H);
      }
    }
  }
});

test('팀색을 바꾸면 팀색 칸만 바뀌고 얼굴·모자는 그대로다(팔레트 스왑)', () => {
  const teamCells = (team, skin) => {
    const pal = characterPalette(skin, team);
    return new Set([pal.T, pal.t, pal.U]);
  };
  for (let s = 0; s < SKINS.length; s++) {
    const a = composeCharacter(s, TEAM_COLORS[0], POSES[0]);
    const b = composeCharacter(s, TEAM_COLORS[1], POSES[0]);
    const ta = teamCells(TEAM_COLORS[0], s);
    const tb = teamCells(TEAM_COLORS[1], s);
    let changed = 0;
    for (let i = 0; i < a.px.length; i++) {
      if (a.px[i] === b.px[i]) continue;
      changed++;
      assert.ok(ta.has(a.px[i]) && tb.has(b.px[i]), `${SKINS[s].name.en}: 팀색이 아닌 칸(${i})까지 바뀌었다`);
    }
    // 몸통이 통째로 팀색이어야 어떤 외형이든 팀이 한눈에 읽힌다.
    assert.ok(changed >= 30, `${SKINS[s].name.en}: 팀색 칸이 ${changed}개뿐 — 팀 구분이 안 된다`);
  }
});

test('외형 그림 수는 서버가 받아 주는 외형 번호 수와 같다', () => {
  // 서버는 SKIN_COUNT로 번호를 검증한다. 그림이 더 적으면 고른 외형이 남의 얼굴로 접히고,
  // 더 많으면 고를 수 없는 외형이 생긴다.
  assert.equal(SKINS.length, SKIN_COUNT);
});

test('외형은 서버가 보낸 번호를 따르고, 범위 밖 값도 그림이 비지 않는다', () => {
  for (let skin = 0; skin < SKIN_COUNT; skin++) assert.equal(skinOf({ skin }), skin);
  for (const skin of [-1, SKIN_COUNT, 999]) {
    const s = skinOf({ skin });
    assert.ok(s >= 0 && s < SKINS.length, `${skin} → ${s}`);
  }
});

test('외곽선은 사방으로 한 칸씩만 두르고 대각선은 채우지 않는다', () => {
  const g = outline(fromRows(['X'], { X: '#ffffff' }), '#000000');
  assert.equal(g.w, 3);
  assert.equal(g.h, 3);
  assert.deepEqual(mask(g), '010111010');
});

test('겹쳐 그리면 뒤에 온 조각이 위로 온다', () => {
  const a = fromRows(['AA'], { A: '#111111' });
  const b = fromRows(['B'], { B: '#222222' });
  const g = compose(2, 1, [{ grid: a, x: 0, y: 0 }, { grid: b, x: 1, y: 0 }]);
  assert.deepEqual(g.px, ['#111111', '#222222']);
});

test('걷는 속도는 주사율과 무관하다 — 144Hz와 60Hz가 1초에 같은 걸음 수를 딛는다', () => {
  const steps = (hz) => {
    let changes = 0;
    let prev = null;
    for (let t = 0; t <= 1000; t += 1000 / hz) {
      const f = charFrame(true, t, 0).legs;
      if (prev !== null && f !== prev) changes++;
      prev = f;
    }
    return changes;
  };
  assert.equal(steps(144), steps(60), '프레임 수로 애니메이션을 넘기면 고주사율에서 빨리 걷는다');
  assert.ok(steps(60) >= 6, '1초에 다리를 거의 안 움직이면 미끄러지는 것처럼 보인다');
});

test('멈춰 있으면 다리는 서 있고 숨만 쉰다', () => {
  const frames = new Set();
  for (let t = 0; t < CHAR_VIS.breathMs; t += 16) frames.add(JSON.stringify(charFrame(false, t, 0)));
  for (const f of frames) assert.equal(JSON.parse(f).legs, 0);
  assert.equal(frames.size, 2, '숨쉬기는 머리를 한 칸 올렸다 내리는 두 상태여야 한다');
});

test('거의 위·아래를 겨눌 때는 직전 방향을 지켜 몸이 떨지 않는다', () => {
  assert.equal(facingLeft(Math.PI, false), true);
  assert.equal(facingLeft(0, true), false);
  assert.equal(facingLeft(-Math.PI / 2 + 0.05, true), true);
  assert.equal(facingLeft(-Math.PI / 2 + 0.05, false), false);
});

test('부활 등장은 정해진 시간 안에 땅에 내려앉는다', () => {
  assert.ok(spawnLook(0).dy < 0);
  assert.ok(spawnLook(0).flash > 0.9);
  assert.deepEqual(spawnLook(CHAR_VIS.spawnMs), { dy: 0, flash: 0 });
  assert.deepEqual(spawnLook(Number.POSITIVE_INFINITY), { dy: 0, flash: 0 });
});

test('머리 위 정보(스프라이트·체력바·이름표·표식)가 서로 겹치지 않는다', () => {
  const L = overheadLayout();
  const bob = PIXEL.scale; // 걷기 바운스 한 칸
  const boost = HIT_VIS.hpBarBoost;
  const hpTop = L.hpY - boost / 2;
  const hpBottom = L.hpY + VIS.hpBarHeight + boost / 2;
  assert.ok(hpBottom < L.spriteTop - bob, `체력바(${hpBottom})가 튀어 오른 머리(${L.spriteTop - bob})에 닿는다`);
  assert.ok(L.nameBottom < hpTop, '이름표가 체력바를 덮는다');
  const nameTop = L.nameBottom - VIS.nameTag.height;
  assert.ok(L.markerTip + VIS.self.bobAmp < nameTop, '내 표식이 흔들리다 이름표에 박힌다');
  // 스프라이트 꼭대기는 실제 그림 높이에서 나와야 한다 — 숫자를 따로 적으면 다음에 또 어긋난다.
  assert.equal(L.spriteTop, CHAR_VIS.footY - CHAR_H * PIXEL.scale);
});

test('걷는 중인지는 위치 변화로 재고, 제자리 떨림에는 다리가 움직이지 않는다', () => {
  const m = new MotionTracker();
  m.observe(1, 0, 0, 0, 0);
  let r;
  for (let t = 16; t <= 320; t += 16) r = m.observe(1, (t / 1000) * 168, 0, 0, t);
  assert.equal(r.moving, true, '기본 이동 속도로 달리는데 서 있는 그림이다');
  for (let t = 336; t <= 900; t += 16) r = m.observe(1, 53.76 + (t % 32 === 0 ? 0.3 : 0), 0, 0, t);
  assert.equal(r.moving, false, '보간 떨림만으로 다리가 움직인다');
});

test('무기 도트는 행 폭이 맞고 팔레트 오타가 없으며 손잡이가 그림 안에 있다', () => {
  for (const [id, art] of Object.entries(WEAPON_PIXELS)) {
    for (const pose of [art, art.pulled].filter(Boolean)) {
      const g = fromRows(pose.rows, weaponPalette('#888888'));
      assert.ok(pose.grip[0] >= 0 && pose.grip[0] <= g.w, `${id} 손잡이 x`);
      assert.ok(pose.grip[1] >= 0 && pose.grip[1] <= g.h, `${id} 손잡이 y`);
    }
  }
});

// ── 지형 ─────────────────────────────────────────────────────────────────────

test('오토타일 마스크는 트인 이웃만 켠다 — 위·오른쪽이 트이면 N|E', () => {
  const open = (dx, dy) => (dx === 0 && dy === -1) || (dx === 1 && dy === 0);
  assert.equal(openMask(open), N | E);
  assert.equal(openMask(() => true), N | E | S | W);
  assert.equal(openMask(() => false), 0);
});

test('모든 타일이 빈칸 없는 16×16 무늬를 갖고, 같은 칸은 언제나 같은 무늬다', () => {
  for (const def of Object.values(TILES)) {
    for (let v = 0; v < 4; v++) {
      const a = tileTexture(def, v);
      assert.equal(a.w, TILE_ART);
      assert.equal(a.px.length, TILE_ART * TILE_ART);
      assert.ok(a.px.every((c) => typeof c === 'string'), `${def.name}에 구멍이 뚫렸다`);
      // 매 프레임 무늬가 바뀌면 가만히 있는 벽이 지글거린다.
      assert.deepEqual(a.px, tileTexture(def, v).px);
    }
  }
  const used = new Set();
  for (let i = 0; i < 256; i++) used.add(variantOf(i));
  assert.equal(used.size, 4, '변형 하나만 쓰이면 맵 전체가 같은 무늬로 반복된다');
});

test('흙벽과 암반은 무늬부터 다르다 — 색을 못 봐도 팔 수 있는지 갈린다', () => {
  const gray = '#777777';
  const dirt = tileTexture({ color: gray, texture: 'dirt', solid: true }, 0).px.join();
  const stone = tileTexture({ color: gray, texture: 'stone', solid: true }, 0).px.join();
  assert.notEqual(dirt, stone);
});

test('굴착이 진행될수록 금이 한 단계씩 깊어지고, 멀쩡하면 금이 없다', () => {
  assert.equal(crackStage(20, 20), 0);
  let prev = 0;
  for (let hp = 19; hp >= 0; hp--) {
    const s = crackStage(hp, 20);
    assert.ok(s >= prev && s >= 1 && s <= 3, `hp ${hp}에서 단계 ${s}`);
    prev = s;
  }
  assert.equal(prev, 3);
  // 다음 단계는 앞 단계의 금을 품어야 한다 — 모양이 갑자기 바뀌면 다른 칸을 치는 것처럼 보인다.
  for (let i = 1; i < CRACKS.length; i++) {
    CRACKS[i - 1].forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === 'x') assert.equal(CRACKS[i][y][x], 'x', `단계 ${i + 1}이 (${x},${y})의 금을 잃었다`);
    }));
  }
});

// ── 타격감 ────────────────────────────────────────────────────────────────────

test('흔들림은 가장 센 것 하나만 살고, 정해진 시간 안에 멎는다(주사율과 무관)', () => {
  for (const hz of [60, 144]) {
    const s = new Shake();
    s.kick(5, 200);
    s.kick(2, 900); // 약한 것이 와도 센 것을 덮지 않는다 — 더하면 폭탄 두 개에 조준이 날아간다
    assert.equal(s.current(), 5);
    for (let t = 0; t < 200; t += 1000 / hz) s.update(1000 / hz);
    s.update(1);
    assert.deepEqual(s.offset(), { x: 0, y: 0 }, `${hz}Hz에서 200ms 뒤에도 흔들린다`);
  }
});

test('고지 장식은 사람이 가까울수록 낮아지고, 경계에서 툭 끊기지 않는다', () => {
  const r = 100;
  assert.equal(outpostDeco(Number.POSITIVE_INFINITY, r), 1);
  assert.equal(outpostDeco(0, r), FX_VIS.decoMin);
  let prev = -1;
  for (let d = 0; d <= 300; d += 1) {
    const v = outpostDeco(d, r);
    assert.ok(v >= prev, '멀어지는데 장식이 줄었다');
    assert.ok(v - Math.max(prev, FX_VIS.decoMin) < 0.05, `${d}px에서 장식이 한 번에 ${v - prev}만큼 뛴다 — 한 발짝마다 깜빡인다`);
    prev = v;
  }
});

test('폭발은 가까울수록 세게 흔들고 멀면 흔들지 않는다', () => {
  assert.ok(blastShake(0, 60) > blastShake(100, 60));
  assert.equal(blastShake(60 * FX_VIS.blastShakeReach, 60), 0);
});

test('도트 숫자는 숫자와 부호만 쓰고, 그 밖은 시스템 글꼴로 넘긴다', () => {
  assert.equal(isPixelText('+12'), true);
  assert.equal(isPixelText('막힘'), false);
  assert.equal(isPixelText(''), false);
  const g = textGrid('42', '#ffffff', '#cccccc', '#000000');
  assert.equal(g.w, 2 * 4 - 1 + 2);
  assert.equal(g.h, 5 + 2);
});

test('건물 생김새는 id가 아니라 속성으로 정해지고, 모든 건물이 그림을 얻는다', () => {
  for (const def of Object.values(STRUCTURES)) {
    const look = structureLook(def);
    assert.ok(STRUCTURE_ART[look], `${def.name}: ${look}`);
  }
  assert.equal(structureLook({ turret: {}, heal: null, friendlyPassable: false }), 'turret');
  assert.equal(structureLook({ turret: null, heal: null, friendlyPassable: false }), 'block');
});

test('카메라 배율은 도트 한 칸을 기기 픽셀 정수 개로 그리고, 작은 화면을 더 줄이지 않는다', async () => {
  const { zoomFor } = await import('../dist-ts/render/camera.js');
  for (const dpr of [1, 1.5, 2]) {
    for (const h of [375, 450, 600, 720, 900, 1080, 1440, 2160]) {
      const z = zoomFor(h, dpr);
      // 아트 1칸 = 월드 2px. 기기 픽셀로 정수가 아니면 도트 폭이 2·3px로 섞여 일렁인다.
      const px = 2 * z * Math.max(1, dpr);
      assert.ok(Math.abs(px - Math.round(px)) < 1e-9, `h=${h} dpr=${dpr}: 도트 한 칸이 ${px}px`);
      assert.ok(z >= 1, `h=${h}: 작은 화면을 ${z}배로 줄였다`);
    }
  }
  assert.ok(zoomFor(1080, 1) > zoomFor(720, 1), '큰 화면에서 캐릭터가 커지지 않는다');
});

test('고지 깃발의 펄럭임 프레임은 크기와 깃대 밑동이 같다 — 다르면 프레임마다 깃발이 들썩인다', async () => {
  const { FLAG_FRAMES, OUTPOST_TOWER, propPalette } = await import('../dist-ts/render/pixel/propPixels.js');
  const [first] = FLAG_FRAMES;
  for (const f of FLAG_FRAMES) {
    assert.equal(f.rows.length, first.rows.length);
    assert.equal(f.rows[0].length, first.rows[0].length);
    assert.deepEqual(f.grip, first.grip);
    // 팔레트 오타는 fromRows가 던진다.
    fromRows(f.rows, propPalette('#fbbf24'));
  }
  fromRows(OUTPOST_TOWER.rows, propPalette('#fbbf24'));
});
