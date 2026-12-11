/**
 * 한국어 사전. 키 집합의 원본이다 — en.ts는 이 키를 전부 가져야 컴파일된다.
 *
 * 무기·타일·건물·모드의 이름과 설명은 여기 없다. 레지스트리 안에 두 언어가 같이
 * 있다(shared/src/weapons.ts 등). 여기는 화면 문장만 둔다.
 *
 * `{name}`은 t()의 params로 바뀐다. 키는 "화면.자리"로 묶어 둔다.
 */
export const ko = {
  // ── 연결 ──
  'conn.connecting': '서버에 연결 중…',
  'conn.retrying': '서버에 연결할 수 없습니다 — 재시도 중',
  'conn.attempt': '{n}번째 시도',

  // ── 메뉴 ──
  'menu.tagline': '맵 한가운데 고지를 10초 지키면 내 것이 된다. 손에 드는 무기는 하나뿐.',
  'menu.defaultName': '광부{n}',
  'menu.pending.rejoin': '다시 접속하는 중…',
  'menu.pending.creating': '방을 만드는 중…',
  'menu.pending.wait': '잠시만요…',
  'menu.pending.joining': '방에 들어가는 중…',
  'menu.pending.starting': '경기를 준비하는 중…',
  'menu.leave': '나가기',
  'menu.back': '← 뒤로',
  'menu.playTitle': '시작',
  'menu.quickPlay': '바로 시작',
  'menu.nameLead': '다른 사람 화면에 뜰 이름',
  'menu.namePlaceholder': '이름 (최대 12자)',
  'menu.solo': '혼자 하기',
  'menu.soloDesc': '모드와 컴퓨터 수를 골라서',
  'menu.multi': '같이 하기',
  'menu.multiDesc': '친구와 코드로 접속 · 2~8명',
  'menu.soloStart': '시작하기',
  'menu.create': '방 만들기',
  'menu.createDesc1': '내가 방장이 된다.',
  'menu.createDesc2': '코드를 받아 팀원에게 알려준다.',
  'menu.createHint': '방을 만든 뒤에도 대기실에서 모드와 컴퓨터 수를 바꿀 수 있습니다.',
  'menu.join': '코드로 들어가기',
  'menu.joinDesc': '방장이 불러 준 4자 코드를 입력한다.',
  'menu.joinLead': '방장이 불러 준 4자 코드를 입력하세요.',
  'menu.joinButton': '입장',

  // ── 모드 고르기 ──
  'mode.hint': '승리 조건이 다릅니다. 둘 중 하나를 고르세요.',
  'mode.sideFfa': '전원이 적이다.',
  'mode.sideTeam': '두 팀으로 나뉜다.',

  // ── 컴퓨터 수와 구도 ──
  'bots.ask': '컴퓨터를 몇 명 넣을까요',
  'bots.count': '컴퓨터 {n}명',
  'lineup.soloWho': '나 + 컴퓨터 {n}명',
  'lineup.groupWho': '사람 {humans}명 + 컴퓨터 {n}명',
  'lineup.ffa': '{who} · {total}인 {mode}',
  'lineup.versus': '{who} · {mine}대{theirs}',
  'lineup.alone': '나 혼자',
  'lineup.withBots': '나와 컴퓨터 {n}명',
  'lineup.soloTeam': '{side} 대 컴퓨터 {n}명 · {mine}대{theirs}',

  // ── 대기실 ──
  'room.shareLead': '이 코드를 같이 할 사람에게 불러 주세요',
  'room.copy': '복사',
  'room.copied': '복사됨',
  'room.settings': '방 설정',
  'room.ready': '준비',
  'room.unready': '준비 취소',
  'room.start': '시작하기',
  'room.waitHost': '방장이 시작하기를 기다리는 중…',
  'room.count': '참가자 {n} / {max}',
  'room.badgeMe': '나',
  'room.badgeHost': '방장',
  'room.badgeBot': '컴',
  'room.statusReady': '준비됨',
  'room.statusOffline': '끊김',
  'room.statusWaiting': '대기',
  'room.needPlayers': '사람이 {min}명 이상이어야 시작할 수 있습니다 (지금 {n}명).',
  'room.oneNotReady': '{name}님이 아직 준비하지 않았습니다.',
  'room.manyNotReady': '{n}명이 아직 준비하지 않았습니다 — {names}',

  // ── 서버가 거절·퇴장시킨 사유 (protocol/messages.ts의 DenyReason·LeftReason) ──
  'deny.createFailed': '방을 만들지 못했습니다',
  'deny.badCode': '코드는 4자입니다',
  'deny.noRoom': '{code} 방이 없습니다',
  'deny.singleRoom': '혼자 하는 방입니다',
  'deny.roomFull': '정원이 찼습니다 ({max}명)',
  'left.roomClosed': '방이 닫혔습니다',
  'left.roomEmpty': '방이 비어 닫혔습니다',

  // ── HUD ──
  'phase.lobby': '대기',
  'phase.prep': '준비',
  'phase.combat': '전투',
  'phase.roundEnd': '라운드 종료',
  'phase.matchEnd': '매치 종료',
  'hud.hints':
    'WASD 이동 · 좌클릭 공격/채굴 · E 줍기 · Q 버리기 · B 건설 · C 무기 출처 · Tab 순위 · H 도움말 · ESC 메뉴',
  'hud.standings': '순위',
  'hud.resources': '광석 {ore}   조각 {shard}',
  'hud.lag': '지연 {ms}ms',
  'hud.round': '라운드 {n}   {score}',
  'hud.roundOf': '라운드 {n}/{total}   {score}',
  'hud.unarmed': '맨손',
  'hud.speed': '이동 {pct}',
  'hud.outsideZone': '구역 밖 — 초당 {dps} 피해',
  'hud.zone': '구역 반경 {n}칸',
  'hud.zoneShrinking': '구역 반경 {n}칸 · 좁아지는 중',
  'hud.menu': '메뉴 (ESC)',

  // ── 고지 배너 ──
  'hill.neutral': '고지 — 중립',
  'hill.owned': '고지 — {team} 점령',
  'hill.sealed': '준비 중 — 중앙이 봉쇄되어 아직 점령할 수 없다',
  'hill.contested': '경합 중 — 점령이 멈췄다 ({pct}%)',
  'hill.capturing': '{team} 점령 중 {pct}%',
  'hill.decaying': '진행 {pct}% (되돌아가는 중)',
  'hill.empty': '비어 있다 — 혼자 {sec}초 서 있으면 점령',

  // ── 순위표 머리 ──
  'table.name': '이름',
  'table.wins': '승',
  'table.hold': '점령',
  'table.kills': '킬',
  'table.deaths': '데스',

  // ── 라운드 종료 ──
  'result.draw': '무승부',
  'result.matchWin': '{who} 최종 승리',
  'result.roundWin': '{who} 라운드 승',
  'result.backToLobby': '곧 대기실로 돌아갑니다 — 거기서 한 판 더 시작하거나 나갈 수 있습니다.',
  'result.toResults': '정산까지 {time}',
  'result.toNextRound': '다음 라운드까지 {time}',
  'result.coreDestroyed': '상대 코어 파괴',
  'result.heldHill': '고지 {sec}초 점령',
  'result.timeUp': '시간 초과 — 고지를 더 오래 지킴',

  // ── 성장: 레벨·외형 해금·일일 미션 (progress/) ──
  'progress.level': 'Lv {n}',
  'progress.xp': '{into} / {need} XP',
  'progress.next': 'Lv {lv}에 {skin} 해금',
  'progress.allOpen': '외형을 전부 열었다',
  'progress.missions': '오늘의 미션',
  'progress.missionXp': '+{xp}',
  'progress.levelUp': 'LEVEL UP!',
  'progress.newSkin': '새 외형 해금!',
  'progress.gain': '+{xp} XP',
  'progress.toast': '미션 완료 · {name} · +{xp} XP',
  'skin.locked': '🔒 Lv {n}',
  'xp.rounds': '참가한 라운드',
  'xp.matches': '끝까지 한 판',
  'xp.kills': '처치',
  'xp.holdSec': '고지를 지킨 초',
  'xp.digs': '파낸 무기',
  'xp.captures': '고지 점령',
  'xp.roundWins': '라운드 승리',
  'xp.matchWins': '최종 승리',
  'xp.missions': '일일 미션',
  'mission.rounds': '라운드 {n}번 끝까지 하기',
  'mission.matches': '매치 {n}번 끝까지 하기',
  'mission.kills': '적 {n}명 처치',
  'mission.holdSec': '고지를 모두 {n}초 지키기',
  'mission.digs': '무기 {n}개 파내기',
  'mission.captures': '고지 {n}번 점령',
  'mission.roundWins': '라운드 {n}번 이기기',
  'mission.matchWins': '매치 {n}번 최종 승리',

  // ── 상태 안내 ──
  'status.loadingMap': '맵을 받는 중…',
  'status.roundOver': '라운드 {n} 종료',
  'status.spectating': '관전 중 — F로 시점 전환, WASD로 이동',
  'status.respawnIn': '부활까지 {time}',
  'status.respawnWait': '부활 대기 중…',
  'status.down': '쓰러졌다',
  'status.downDetail': '{left} · 들고 있던 무기는 쓰러진 자리에 남았다',
  'pause.title': '일시정지',
  'pause.detail': '서버는 계속 돌아갑니다 — 그 자리에 서 있게 됩니다',
  'pause.detailFrozen': '게임이 멈췄습니다',
  'pause.resume': '계속하기',

  // ── 화면 중앙 알림 ──
  'announce.fight': '전투 시작',
  'announce.fightSub': '고지로!',
  'announce.zone': '구역이 좁아진다',
  'announce.zoneSub': '경계 안으로',
  'announce.hillYou': '고지를 차지했다!',
  'announce.hillTeam': '우리 팀이 고지를 차지했다!',
  'announce.hillYouSub': '버텨라 — 시간이 쌓인다',
  'announce.hillLost': '고지를 빼앗겼다!',
  'announce.hillTaken': '{name} 고지 점령!',
  'announce.streak.double': '더블 킬!',
  'announce.streak.triple': '트리플 킬!',
  'announce.streak.rampage': '광란!',
  'announce.streak.unstoppable': '막을 수 없다!',
  'announce.streakSub': '{n}연속 처치',
  'announce.streakFeed': '{name} — {word}',

  // ── 전리품 안내판(C) ──
  'loot.tiers': '같은 무기도 자루마다 등급이 있다 — 높을수록 사람에게 더 아프다',
  'loot.named': '{rarity} {weapon}',
  'loot.reveal': '{rarity} {weapon}!',
  'loot.revealSub': '피해 +{pct}%',
  'loot.title': '무기는 만들 수 없다. 땅에서 나온다.',
  'loot.odds': '{dirt} {dirtPct} · {vein} {veinPct} 확률로 드랍 · 죽은 사람도 들고 있던 걸 떨군다',
  'loot.medkit':
    '구급품은 뚫은 칸에서 {pct} 확률로 따로 나온다(+{hp} 회복). 체력이 가득하면 줍지 않고 바닥에 남으므로, 다친 뒤 되돌아가면 된다.',
  'loot.ore': '광석은 벽·문·화톳불에 쓴다. {turret}만 코어 조각을 요구하고, 조각은 적을 죽이거나 맵 중앙을 점령해야 나온다.',

  // ── 건설 팔레트(B) ──
  'build.title': '건설 — 망치를 든 채로 좌클릭. 숫자키로 고른다',
  'build.cost': '광석 {ore}',
  'build.costShard': '광석 {ore} · 조각 {shard}',

  // ── 터치 조작 ──
  'touch.move': '이동',
  'touch.aim': '조준 · 공격',
  'touch.pickup': '줍기',
  'touch.drop': '버리기',
  'touch.place': '설치',
  'touch.build': '건설',
  'touch.loot': '무기표',
  'touch.menu': '메뉴',

  // ── 세로 화면 안내 ──
  'gate.title': '가로로 돌려 주세요',
  'gate.detail': '세로로는 맵이 거의 보이지 않습니다.',
  'gate.skip': '그냥 진행',

  // ── 캔버스 위 글자(render/) ──
  'fx.blocked': '막힘',
  'fx.captured': '{team} 고지 점령!',
  'fx.bounty': '+{ore} 광석 · +{shard} 조각',
  'fx.contested': '경합!',
  'tag.me': '나 ({name})',
  'tag.wanted': '현상수배',
  'announce.bountyClaimed': '현상금 획득!',
  'announce.bountyClaimedSub': '1등의 무기가 한 등급 올라 떨어졌다',
  'announce.bountyLost': '현상금이 털렸다',
  'announce.bountyLostSub': '1등은 모두의 표적이다',
  'team.n': '{n}팀',
  'team.me': '나',
  'zone.warn': '구역 밖 — 안으로!',

  // ── 컴퓨터 난이도 ──
  'difficulty.ask': '컴퓨터 실력',
  'difficulty.easy': '쉬움',
  'difficulty.normal': '보통',
  'difficulty.hard': '어려움',
};
