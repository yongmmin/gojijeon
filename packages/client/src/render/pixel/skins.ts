/**
 * 캐릭터 외형 레지스트리.
 *
 * 외형 하나 = 머리 그림 하나 + 그 머리만 쓰는 색 몇 개. 몸통·다리는 모두 같고,
 * 몸통은 **팀색 작업복**이다. 그래서 어떤 머리를 골라도 팀은 몸에서 한눈에 읽힌다.
 * 외형끼리는 머리 실루엣(헬멧·귀·뿔·갓·방울)으로 갈린다 — 색이 아니라 모양이어야
 * 같은 팀 네 명이 섞여도 누가 누군지 보인다.
 *
 * 방향: 땅 파는 게임이라 땅 밑에 사는 것들과 광부다. 큰 머리, 큰 눈, 짧은 다리.
 * 버린 안: 콩 모양 몸통 + 가로 바이저 — 사용자가 금지했다(남의 게임을 베낀 것으로 보인다).
 *
 * 새 외형 = 아래 표에 항목 하나. 그리는 코드는 손대지 않는다.
 *
 * 문자 규약(공통 팔레트, character.ts):
 *   T t U  팀색 바탕/어둠/빛 — 팔레트 스왑 대상
 *   S s    피부(손도 이 색이다. 동물은 털색으로 덮어쓴다)
 *   W E    눈 하이라이트/눈동자(입도 E)   P 볼터치
 * 나머지 문자는 외형마다 palette에서 정한다.
 * 얼굴은 오른쪽을 조금 보고 있게 그린다 — 왼쪽 조준은 좌우 반전으로 해결한다.
 */
import type { LocalText } from '@gojijeon/shared';
import type { Palette } from './grid.js';

export interface SkinDef {
  readonly id: string;
  /** 고르는 화면에 쓸 이름. */
  readonly name: LocalText;
  /** 머리 그림. 폭 16, 맨 아래 행이 턱이다(몸통 위에 얹힌다). */
  readonly head: readonly string[];
  /** 이 외형만의 색. 공통 팔레트를 덮어쓸 수도 있다(동물의 손 = 털색). */
  readonly palette: Palette;
}

export const HEAD_W = 16;

export const SKINS: readonly SkinDef[] = [
  {
    id: 'miner', name: { ko: '광부', en: 'Miner' },
    // 둥근 안전모 + 이마의 램프. 땅굴에서 제일 먼저 떠오르는 얼굴.
    head: [
      '......yYYy......',
      '....yYYYYYYy....',
      '...yYYYYYLLYy...',
      '..yYYYYYYLLYYy..',
      '..yYYYYYYYYYYy..',
      '.yyyyyyyyyyyyyy.',
      '..SSSSSSSSSSSS..',
      '..SSSSWESSWESS..',
      '..SSSSEESSEESS..',
      '..SPSSEESSEESP..',
      '..SSSSSSSESSSS..',
      '...SSSSSSSSSS...',
      '....ssssssss....',
    ],
    palette: { Y: '#facc15', y: '#b7791f', L: '#fffbe6' },
  },
  {
    id: 'mole', name: { ko: '두더지', en: 'Mole' },
    // 눈높이에서 양옆으로 튀어나온 작은 귀 + 분홍 코. 머리가 가로로 넓다.
    head: [
      '.....fFFFFf.....',
      '...fFFFFFFFFf...',
      '..fFFFFFFFFFFf..',
      '..FFFFFFFFFFFF..',
      'ffFFFFWEFFWEFFff',
      'ffFFFFEEFFEEFFff',
      '.fFPFFEEFFEEFPf.',
      '..FFFFFFFNNFFF..',
      '..fFFFFFNNNNFf..',
      '...fFFFFFFFFf...',
      '....ffffffff....',
    ],
    palette: { F: '#6d5a4e', f: '#463830', N: '#f9a8c0', S: '#6d5a4e', s: '#463830' },
  },
  {
    id: 'rabbit', name: { ko: '굴토끼', en: 'Bunny' },
    // 위로 솟은 긴 귀. 가장 키가 큰 실루엣이라 멀리서도 바로 갈린다.
    head: [
      '...fF......Ff...',
      '...FPf....fPF...',
      '...FPF....FPF...',
      '...FPF....FPF...',
      '...fFf....fFf...',
      '...fFFFFFFFFf...',
      '..fFFFFFFFFFFf..',
      '..FFFFWEFFWEFF..',
      '..FFFFEEFFEEFF..',
      '..FPFFEEFFEEFPF.',
      '..FFFFFFFPFFFF..',
      '...fFFFFFFFFf...',
      '....ffffffff....',
    ],
    palette: { F: '#f3efe6', f: '#c9bfae', P: '#f9a8c0', S: '#f3efe6', s: '#c9bfae' },
  },
  {
    id: 'bear', name: { ko: '아기곰', en: 'Cub' },
    // 머리 위 양쪽의 동그란 귀 + 밝은 주둥이.
    head: [
      '..fFf......fFf..',
      '.fFPFf....fFPFf.',
      '.fFFFFFFFFFFFFf.',
      '..FFFFFFFFFFFF..',
      '..FFFFWEFFWEFF..',
      '..FFFFEEFFEEFF..',
      '..FPFFEEFFEEFP..',
      '..FFFFFMMMMFFF..',
      '..fFFFMMEEMMFf..',
      '...fFFFMMMMFf...',
      '....ffffffff....',
    ],
    palette: { F: '#8b5e3c', f: '#5e3b22', M: '#ecd2ad', P: '#d98c7a', S: '#8b5e3c', s: '#5e3b22' },
  },
  {
    id: 'fox', name: { ko: '사막여우', en: 'Fennec' },
    // 뾰족한 두 귀 + 볼에서 삐져나온 흰 털. 곰과 귀 모양이 정반대다.
    head: [
      '..f..........f..',
      '..Ff........fF..',
      '..FFf......fFF..',
      '..FPFfFFFFfFPF..',
      '..FFFFFFFFFFFF..',
      '..FFFFWEFFWEFF..',
      '..FFFFEEFFEEFF..',
      '.MFFFFEEFFEEFFM.',
      '.MMMFFFFFFFFMMM.',
      '..MMMMMMMEMMMM..',
      '...MMMMMMMMMM...',
      '.....MMMMMM.....',
    ],
    palette: { F: '#d9772e', f: '#9a4f1a', M: '#fbf3e4', P: '#f4c2a1', S: '#d9772e', s: '#9a4f1a' },
  },
  {
    id: 'mushroom', name: { ko: '버섯돌이', en: 'Shroom' },
    // 머리보다 넓은 갓. 갓이 팀색이라 이 외형은 멀리서 팀이 제일 잘 보인다.
    head: [
      '.....tTTTTt.....',
      '...tTTWWTTTTt...',
      '..tTTTWWTTTWWt..',
      '.tTTTTTTTTTWWTt.',
      'tTWWTTTTTTTTTTTt',
      'tTWWTTTTTWWTTTTt',
      'tttttttttttttttt',
      '...SSSSSSSSSS...',
      '...SSSWESWESS...',
      '...SSSEESEESS...',
      '...SPSEESEESP...',
      '...SSSSSSESSS...',
      '....ssssssss....',
    ],
    palette: { S: '#f7e7c6', s: '#d6c09a' },
  },
  {
    id: 'dokkaebi', name: { ko: '꼬마도깨비', en: 'Dokkaebi' },
    // 정수리의 외뿔 + 덥수룩한 머리 + 송곳니. 유일하게 가운데가 뾰족하다.
    head: [
      '.......H........',
      '......HHh.......',
      '......HHH.......',
      '...hhhhhhhhhh...',
      '..hhhhhhhhhhhh..',
      '..hFFFFFFFFFFh..',
      '..FFFFWEFFWEFF..',
      '..FFFFEEFFEEFF..',
      '..FPFFEEFFEEFP..',
      '..FFFFFEEEFFFF..',
      '...FFFFWFWFFF...',
      '....ffffffff....',
    ],
    palette: { F: '#7cc8a4', f: '#4b8f70', H: '#fde68a', h: '#33263d', S: '#7cc8a4', s: '#4b8f70' },
  },
  {
    id: 'beanie', name: { ko: '털모자', en: 'Beanie' },
    // 팀색 털모자 + 꼭대기 방울. 광부 다음으로 "사람"인 외형.
    head: [
      '.......UU.......',
      '......UUUU......',
      '.....tTTTTt.....',
      '...tTTTTTTTTt...',
      '..tTTTTTTTTTTt..',
      '..UUUUUUUUUUUU..',
      '..hSSSSSSSSSSh..',
      '..SSSSWESSWESS..',
      '..SSSSEESSEESS..',
      '..SPSSEESSEESP..',
      '..SSSSSSSESSSS..',
      '...SSSSSSSSSS...',
      '....ssssssss....',
    ],
    palette: { h: '#5b3a29' },
  },
];

/** 가장 키 큰 머리. 이름표 높이를 모든 외형에 똑같이 맞추는 기준이다. */
export const MAX_HEAD_H = SKINS.reduce((m, s) => Math.max(m, s.head.length), 0);

/**
 * 이 플레이어의 외형 번호. **외형을 고르는 곳은 여기 한 곳뿐이다.**
 *
 * 번호는 플레이어가 메뉴에서 고르고 서버가 검증해 보낸다(shared/cosmetics.ts).
 * 범위 밖 값이 와도 그림이 비지 않게 한 번 더 접는다.
 */
export const skinOf = (player: { readonly skin: number }): number =>
  ((player.skin % SKINS.length) + SKINS.length) % SKINS.length;
