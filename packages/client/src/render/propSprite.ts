/**
 * 소품 도트(propPixels) → 캐시된 스프라이트. 고유색마다 한 장씩 굽는다.
 *
 * 외곽선은 바닥에 놓이는 물건(드롭·투사체·코어)에는 두르고, 한 칸을 꽉 채우는
 * 건물에는 두르지 않는다 — 두르면 옆 칸으로 한 픽셀 삐져나와 벽 이음매가 지저분해진다.
 */
import { fromRows, outline } from './pixel/grid';
import { PROP_OUTLINE, propPalette, type PropArt } from './pixel/propPixels';
import { pixelSprite, type Sprite } from './spriteCache';

export const propSprite = (name: string, art: PropArt, color: string, outlined = true): Sprite =>
  pixelSprite(`p:${name}:${color}:${outlined ? 1 : 0}`, () => {
    const g = fromRows(art.rows, propPalette(color));
    return outlined
      ? { grid: outline(g, PROP_OUTLINE), grip: [art.grip[0] + 1, art.grip[1] + 1] }
      : { grid: g, grip: art.grip };
  });
