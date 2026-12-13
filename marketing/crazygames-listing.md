# CrazyGames 제출 문안 — Hold the Hill

포털 양식(developer.crazygames.com)에 붙여 넣을 영어 원문. 아래 한국어는 뜻 확인용이다.
포털 문서에 글자 수 제한이 없어서, 양식에서 잘리면 짧은 판을 쓴다.

## 제목
Hold the Hill

## 짧은 설명 (한 줄)
Dig for weapons, rush the Hill, and hold it alone for 10 seconds to make it yours.

> 땅을 파서 무기를 찾고, 고지로 달려가, 혼자 10초를 버티면 내 것.

## 설명
A cute pixel king-of-the-hill brawler where the ground itself is your armory.

There's one Hill in the middle of the map. Stand on it alone for 10 seconds and it's yours — and a turret rises beside it. But you only have one hand: hold a pickaxe and you can dig but barely fight; pick up a sword and you can fight but can't dig.

You can't craft weapons. You dig them up. Every wall you break might drop a dagger, a spear, a bow, a shield, shurikens, a hammer, or a bomb. Every fighter you take down drops whatever they were holding.

- Dig your own tunnels to flank the Hill — or blow a hole straight through with a bomb.
- Build walls, doors and turrets with the Hammer.
- Free-for-all or Teams, against bots from Easy to Hard.
- 8 characters to choose from.

> 땅이 곧 무기고인 귀여운 도트 고지 쟁탈전. 맵 한가운데 고지에 혼자 10초 서 있으면
> 내 것이 되고 포탑이 선다. 손은 하나뿐 — 곡괭이를 들면 파지만 싸움은 약하고, 칼을
> 들면 싸우지만 못 판다. 무기는 만들 수 없고 파내야 한다. 벽을 부수면 단검·창·활·
> 방패·표창·망치·폭탄이 나올 수 있고, 쓰러뜨린 상대는 들고 있던 것을 떨어뜨린다.
> 굴을 파서 우회하거나 폭탄으로 뚫고, 망치로 벽·문·포탑을 짓는다. 개인전·팀전,
> 봇 난이도 쉬움~어려움, 캐릭터 8종.

## 조작법
- **WASD** — Move
- **Mouse** — Aim
- **Left click** (hold) — Attack / Dig
- **E** — Pick up
- **Q** — Drop what you're holding
- **B** — Build menu (with a Hammer), number keys to choose
- **C** — Where weapons come from
- **Tab** — Rankings
- **M** — Mute
- **Esc** — Menu / pause

Touch: left stick to move, right stick to aim and attack.

## 태그 후보
io, pvp, multiplayer(멀티 오픈 후), pixel, digging, king of the hill, bots, arena, cute

## 카테고리 후보
Action (또는 .io)

## 제출 옵션 메모
- 모바일: 실제 휴대폰 확인 전에는 **데스크톱 전용**으로 제출한다. 터치 조작은 있지만 실기기 검증이 없다.
- 방향: 가로(landscape).
- 멀티플레이: 서버 배포 전까지 없음(혼자 하기만). 서버가 생기면 `VITE_SERVER_URL`을 넣어 다시 빌드한다.
- 빌드: `node tools/portal-build.mjs crazygames` → `release/hold-the-hill-crazygames-<커밋>.zip`
- 커버: `marketing/cover-1920x1080.png`, `cover-800x1200.png`, `cover-800x800.png`
- 영상: `marketing/preview-landscape.mp4`, `preview-portrait.mp4` (저장소에는 안 넣는다)
  1. `npm run dev` 후 Chrome에서 `/?showcase=landscape`, `/?showcase=portrait`를 열고 탭을 앞에 둔 채 기다린다
     (고지 싸움이 붙으면 18.5초 녹화, 탭 제목이 saved로 바뀌면 끝).
  2. 브라우저 녹화는 용량이 50MB를 넘으므로 `swift tools/compress-video.swift marketing/preview-<방향>.mp4 14`로 줄인다.
- 제출 전 체크리스트(포털): 다른 사람이 처음부터 끝까지 한 판을 해 봐야 한다.
