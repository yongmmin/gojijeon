/**
 * 외형. 게임 규칙에는 아무 영향이 없고, 남에게 어떻게 보이는가만 정한다.
 *
 * 실제 그림은 클라의 SKINS 레지스트리에 있다. 여기 개수가 있는 이유는 서버가
 * 클라가 보낸 값을 검증해야 하기 때문이다 — 둘이 어긋나면 클라 테스트가 잡는다.
 */
export const SKIN_COUNT = 8;

/** 믿을 수 없는 입력을 유효한 외형 번호로. 모르는 값은 0번(기본 외형). */
export const toSkin = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < SKIN_COUNT ? v : 0;

export const randomSkin = (): number => Math.floor(Math.random() * SKIN_COUNT);
