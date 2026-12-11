/**
 * 무기 스프라이트.
 *
 * 굽는 일은 spriteCache가 한다. 여기서는 무기 레지스트리(색)와 도트 그림(weaponPixels)을
 * 붙여 캐시 키를 만드는 일만 한다. 그림이 없는 무기는 null — 부르는 쪽이
 * kind 폴백 도형으로 그린다.
 */
import { WEAPONS, type WeaponId } from '@gojijeon/shared';
import { fromRows, outline } from './pixel/grid';
import { WEAPON_OUTLINE, WEAPON_PIXELS, weaponPalette, type WeaponPose } from './pixel/weaponPixels';
import { drawSprite, gridCanvas, pixelSprite, type DrawOpts, type Sprite } from './spriteCache';

const poseOf = (id: WeaponId, pulled: boolean): WeaponPose | null => {
  const art = WEAPON_PIXELS[id];
  if (!art) return null;
  return pulled && art.pulled ? art.pulled : art;
};

const gridOf = (id: WeaponId, pose: WeaponPose) =>
  outline(fromRows(pose.rows, weaponPalette(WEAPONS[id].color)), WEAPON_OUTLINE);

export const weaponSprite = (id: WeaponId, pulled = false): Sprite | null => {
  const pose = poseOf(id, pulled);
  if (!pose) return null;
  const variant = pose === WEAPON_PIXELS[id] ? '' : ':pulled';
  // 외곽선이 사방으로 한 칸씩 늘리므로 기준점도 한 칸 밀린다.
  return pixelSprite(`w:${id}${variant}`, () => ({
    grid: gridOf(id, pose),
    grip: [pose.grip[0] + 1, pose.grip[1] + 1],
  }));
};

/** 첫 교전 전에 미리 굽는다. 동기라 늦어도 깜빡이지는 않지만, 첫 휘두름의 끊김을 피한다. */
export const prewarmWeaponSprites = (): void => {
  for (const id of Object.keys(WEAPON_PIXELS) as WeaponId[]) {
    weaponSprite(id, false);
    weaponSprite(id, true);
  }
};

const iconUrls = new Map<WeaponId, string>();
/** 아이콘은 DOM <img>가 늘려 그리면 번진다. 미리 크게 구워 두면 축소만 일어나 또렷하다. */
const ICON_UPSCALE = 4;

/** HUD·목록용 아이콘 주소. 손에 든 그림과 같은 도트다. 그림이 없는 무기는 null(색 견본 폴백). */
export const weaponIconUrl = (id: WeaponId): string | null => {
  const hit = iconUrls.get(id);
  if (hit) return hit;
  const pose = poseOf(id, false);
  if (!pose) return null;
  const art = gridCanvas(gridOf(id, pose));
  const big = document.createElement('canvas');
  // 정사각형에 가운데 맞춤 — 긴 창과 작은 표창이 같은 칸 안에서 비교된다.
  const side = Math.max(art.width, art.height) * ICON_UPSCALE;
  big.width = side;
  big.height = side;
  const c = big.getContext('2d');
  if (!c) return null;
  c.imageSmoothingEnabled = false;
  const w = art.width * ICON_UPSCALE;
  const h = art.height * ICON_UPSCALE;
  c.drawImage(art, (side - w) / 2, (side - h) / 2, w, h);
  const url = big.toDataURL();
  iconUrls.set(id, url);
  return url;
};

/** 그립을 (x, y)에 두고 `angle` 방향으로 눕혀 그린다. 그림이 없으면 false — 폴백으로. */
export const drawWeaponSprite = (
  ctx: CanvasRenderingContext2D,
  id: WeaponId,
  x: number,
  y: number,
  angle: number,
  opts: DrawOpts & { pulled?: boolean } = {},
): boolean => {
  const sp = weaponSprite(id, opts.pulled ?? false);
  if (!sp) return false;
  drawSprite(ctx, sp, x, y, angle, opts);
  return true;
};
