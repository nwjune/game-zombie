import assert from 'node:assert/strict';
import { ZombieGameEngine } from '../server/gameEngine';

function runTests() {
  // 1. 30명 입장 및 최초 좀비 4명 배정 확인
  const engine = new ZombieGameEngine();
  engine.updateConfig({
    initialZombies: 4,
    totalRounds: 3,
    cureWindowSec: 300,
    minTouchesPerRound: 1,
    maxTouchesPerRound: 2,
    initialCures: 1,
  });

  const ids: string[] = [];
  for (let i = 1; i <= 30; i++) {
    const res = engine.joinPlayer(`학생${i}`);
    assert.equal(res.ok, true, `학생${i} 입장에 성공해야 합니다`);
    if (res.ok) ids.push(res.playerId);
  }
  assert.equal(engine.getPlayerCount(), 30);

  const startRes = engine.startGame();
  assert.equal(startRes.ok, true);
  assert.equal(engine.getPhase(), 'ROLE_REVEAL');

  const hostAfterStart = engine.getHostView();
  const initialZombies = hostAfterStart.hostSecretPlayers.filter((p) => p.isInitialZombie);
  const initialHumans = hostAfterStart.hostSecretPlayers.filter((p) => p.role === 'human');
  assert.equal(initialZombies.length, 4, '최초 좀비는 4명이어야 합니다');
  assert.equal(initialHumans.length, 26, '초기 인간은 26명이어야 합니다');

  // 1라운드 진입
  const adv1 = engine.advancePhase();
  assert.equal(adv1.ok, true);
  assert.equal(engine.getPhase(), 'ROUND_ACTIVE');

  const h1 = initialHumans[0];
  const h2 = initialHumans[1];
  const h3 = initialHumans[2];
  const h4 = initialHumans[3];
  const h5 = initialHumans[4];
  const h6 = initialHumans[5];
  const h7 = initialHumans[6];
  const hNoTouch = initialHumans[7];
  const z1 = initialZombies[0];
  const z2 = initialZombies[1];
  const z3 = initialZombies[2];
  const z4 = initialZombies[3];

  const getTouchCode = (id: string) => engine.getPlayerView(id).me!.touchCode;
  const getHostPlayer = (id: string) =>
    engine.getHostView().hostSecretPlayers.find((p) => p.id === id)!;

  const t0 = 1_700_000_000_000;

  // 2. 자기 자신 터치 거부 검증
  const selfReq = engine.requestTouch(h1.id, getTouchCode(h1.id), t0);
  assert.equal(selfReq.ok, false, '자기 자신 터치는 거부되어야 합니다');

  // 3. human + human 터치 시 내부 점수는 오르지만 플레이어 뷰는 비공개(null)
  const req12 = engine.requestTouch(h1.id, getTouchCode(h2.id), t0);
  assert.equal(req12.ok, true);
  if (req12.ok) {
    const resp = engine.respondTouch(h2.id, req12.request.id, true, t0);
    assert.equal(resp.ok, true);
    if (resp.ok) assert.equal(resp.accepted, true);
  }
  assert.equal(getHostPlayer(h1.id).score, 1, '호스트 뷰에서는 즉시 승점이 반영되어야 합니다');
  assert.equal(
    engine.getPlayerView(h1.id).me!.score,
    null,
    '게임 종료 전에는 개인 승점이 비공개(null)여야 합니다'
  );

  // 4. 중복 터치 거부 검증
  const dupReq = engine.requestTouch(h1.id, getTouchCode(h2.id), t0);
  assert.equal(dupReq.ok, false, '이미 터치한 상대와의 중복 터치는 거부되어야 합니다');

  // 5. zombie + human 터치 즉시 내부 감염 처리 + 플레이어 뷰 마스킹 검증
  const reqZ1H2 = engine.requestTouch(z1.id, getTouchCode(h2.id), t0);
  assert.equal(reqZ1H2.ok, true);
  if (reqZ1H2.ok) {
    const resp = engine.respondTouch(h2.id, reqZ1H2.request.id, true, t0);
    assert.equal(resp.ok, true);
  }
  assert.equal(getHostPlayer(h2.id).role, 'zombie', '좀비와 터치 즉시 내부적으로는 감염되어야 합니다');
  assert.equal(
    engine.getPlayerView(h2.id).me!.role,
    'human',
    '플레이어 뷰에서는 감염되어도 정체가 human으로 마스킹되어야 합니다'
  );

  // 같은 라운드 내 즉시 감염 및 즉시 전염 검증: z4가 h7을 감염시킨 뒤 같은 라운드에서 h7이 h3와 터치하면 h3도 즉시 감염
  const reqZ4H7 = engine.requestTouch(z4.id, getTouchCode(h7.id), t0);
  if (reqZ4H7.ok) engine.respondTouch(h7.id, reqZ4H7.request.id, true, t0);
  assert.equal(getHostPlayer(h7.id).role, 'zombie');
  const reqH7H3 = engine.requestTouch(h7.id, getTouchCode(h3.id), t0 + 10_000);
  if (reqH7H3.ok) engine.respondTouch(h3.id, reqH7H3.request.id, true, t0 + 10_000);
  assert.equal(
    getHostPlayer(h3.id).role,
    'zombie',
    '같은 라운드에서 새로 감염된 h7과 터치한 h3도 즉시 감염되어야 합니다'
  );
  assert.equal(getHostPlayer(h3.id).score, 0, '감염 터치에서는 승점이 오르지 않아야 합니다');

  // 6. 최대 터치 초과 거부 검증 (h2는 이미 h1, z1과 2회 터치함)
  const overReq = engine.requestTouch(h2.id, getTouchCode(h3.id), t0);
  assert.equal(overReq.ok, false, '최대 터치 횟수(2회) 초과 요청은 거부되어야 합니다');

  // 7. 개별 치료제(5분 제한) 라운드 중 사용 검증
  // h2가 감염 2분 뒤(t0 + 120s)에 치료제 사용 -> 인간 회복, liveCounts는 라운드 종료 전까지 불변
  const h2Cure = engine.useCure(h2.id, t0 + 120_000);
  assert.equal(h2Cure.ok, true);
  assert.equal(getHostPlayer(h2.id).role, 'human', '5분 내 치료제 사용 시 인간으로 회복되어야 합니다');
  assert.equal(engine.getPlayerView(h2.id).me!.curesLeft, 0);
  assert.deepEqual(
    engine.getBoardView().liveCounts,
    { humanCount: 26, zombieCount: 4 },
    '라운드 종료 전까지 전체 확정 인원 수는 변하지 않아야 합니다'
  );

  // 최초 좀비 z1도 블러핑/소모용으로 치료제 사용 가능(1 -> 0 차감, 최초 좀비는 인간 회복 불가)
  assert.equal(engine.useCure(z1.id, t0 + 120_000).ok, true, '최초 좀비도 치료제를 소모할 수 있어야 합니다');
  assert.equal(engine.getPlayerView(z1.id).me!.curesLeft, 0, '최초 좀비의 치료제 수량이 1에서 0으로 줄어들어야 합니다');
  assert.equal(getHostPlayer(z1.id).role, 'zombie', '최초 좀비는 치료제를 사용해도 좀비로 유지되어야 합니다');
  assert.equal(engine.useCure(z1.id, t0 + 125_000).ok, false, '최초 좀비도 치료제가 0개면 다시 사용할 수 없습니다');
  assert.ok(
    engine.getBoardView().cureRecords.some((c) => c.playerId === z1.id),
    '전광판 치료제 사용 기록에 최초 좀비의 사용 내역이 표시되어야 합니다'
  );
  assert.equal(
    engine.getBoardView().players.find((p) => p.id === z1.id)?.usedCureCount,
    1,
    '전광판 참가자 요약에도 치료 사용 횟수가 반영되어야 합니다'
  );

  // 감염된 h3가 1라운드 내 치료제 사용 -> 인간으로 회복 후 h4와 터치해 +1점
  assert.equal(engine.useCure(h3.id, t0 + 120_000).ok, true, '1라운드 내 치료제 사용으로 회복 가능해야 합니다');
  assert.equal(engine.getPlayerView(h3.id).me!.curesLeft, 0);
  assert.equal(getHostPlayer(h3.id).role, 'human');
  assert.equal(engine.useCure(h3.id, t0 + 130_000).ok, false, '치료제가 0개면 사용할 수 없습니다');

  // h3-h4 터치(+1), z2-h5(t0) 감염 후 같은 라운드 내 5분 초과 치료 실패, z3-h6(t0 + 200s) 미치료 상태로 1라운드 종료
  const req34 = engine.requestTouch(h3.id, getTouchCode(h4.id), t0 + 135_000);
  if (req34.ok) engine.respondTouch(h4.id, req34.request.id, true, t0 + 135_000);
  assert.equal(getHostPlayer(h3.id).score, 1);
  assert.equal(getHostPlayer(h4.id).score, 1);

  const reqZ2H5 = engine.requestTouch(z2.id, getTouchCode(h5.id), t0);
  if (reqZ2H5.ok) engine.respondTouch(h5.id, reqZ2H5.request.id, true, t0);
  assert.equal(engine.useCure(h5.id, t0 + 350_000).ok, true);
  assert.equal(engine.getPlayerView(h5.id).me!.curesLeft, 0);
  assert.equal(getHostPlayer(h5.id).role, 'zombie', '같은 라운드라도 개인 제한 시간(5분)이 지나면 회복되지 않아야 합니다');

  const reqZ3H6 = engine.requestTouch(z3.id, getTouchCode(h6.id), t0 + 200_000);
  if (reqZ3H6.ok) engine.respondTouch(h6.id, reqZ3H6.request.id, true, t0 + 200_000);

  // 8. 1라운드 종료 -> 2라운드 즉시 진입 (ROUND_SETTLE 없이 ROUND_ACTIVE)
  const endR1 = engine.advancePhase();
  assert.equal(endR1.ok, true);
  assert.equal(engine.getPhase(), 'ROUND_ACTIVE');
  assert.equal(getHostPlayer(hNoTouch.id).role, 'zombie', '미터치 인간은 1라운드 종료 시 좀비화되어야 합니다');
  assert.deepEqual(
    engine.getBoardView().liveCounts,
    { humanCount: 4, zombieCount: 26 },
    '1라운드 종료 후 2라운드 시작 시 확정 인원이 공개되어야 합니다 (h1, h2, h3, h4 생존)'
  );

  // 스냅샷 직렬화/복원 검증 (치료 기록 및 전체 터치 이력 포함)
  const exported = engine.exportSnapshot();
  const restored = new ZombieGameEngine();
  assert.equal(restored.importSnapshot(exported), true);
  assert.equal(restored.getPlayerCount(), 30);
  assert.deepEqual(restored.getBoardView().liveCounts, { humanCount: 4, zombieCount: 26 });
  assert.equal(restored.getBoardView().cureRecords.length, 4);
  assert.ok(restored.getBoardView().allTouches.some((t) => t.round === 1));

  // 9. 2라운드: 라운드 경계 넘긴 치료 차단 검증 & 일시정지 연장 검증
  // h6는 1R(t0 + 200s)에 감염됨 -> 300s 창(t0 + 500s)이 아직 남은 t0 + 260s(2R)에 치료제를 써도 라운드가 끝나서 회복 불가
  assert.equal(engine.getPlayerView(h6.id).me!.role, 'human', '2라운드에서도 감염된 h6의 정체는 가려져야 합니다');
  assert.equal(engine.useCure(h6.id, t0 + 260_000).ok, true);
  assert.equal(engine.getPlayerView(h6.id).me!.curesLeft, 0);
  assert.equal(
    getHostPlayer(h6.id).role,
    'zombie',
    '개인 치료 제한 시간이 남았더라도 라운드가 끝날 때까지 치료하지 않으면 좀비로 확정되어야 합니다'
  );

  // h5는 1R에 감염됨 -> 2R에 h1을 터치하면 h1 감염
  const reqH5H1 = engine.requestTouch(h5.id, getTouchCode(h1.id), t0 + 310_000);
  assert.equal(reqH5H1.ok, true);
  if (reqH5H1.ok) engine.respondTouch(h1.id, reqH5H1.request.id, true, t0 + 310_000);
  assert.equal(getHostPlayer(h1.id).role, 'zombie', 'h1이 즉시 감염되어야 합니다');

  // h1이 t0 + 350s에 즉시 치료제 사용 -> 회복
  assert.equal(engine.useCure(h1.id, t0 + 350_000).ok, true);
  assert.equal(getHostPlayer(h1.id).role, 'human');

  // 미터치 감염자 hNoTouch도 치료제를 소모할 순 있지만 회복 불가
  assert.equal(engine.useCure(hNoTouch.id, t0 + 350_000).ok, true);
  assert.equal(getHostPlayer(hNoTouch.id).role, 'zombie');

  // 일시정지 중 tick() 시 치료 제한 시간 연장 검증
  // h4가 z1에게 t0 + 350s에 감염됨 (마감 t0 + 650s)
  const reqZ1H4 = engine.requestTouch(z1.id, getTouchCode(h4.id), t0 + 350_000);
  if (reqZ1H4.ok) engine.respondTouch(h4.id, reqZ1H4.request.id, true, t0 + 350_000);
  assert.equal(getHostPlayer(h4.id).role, 'zombie');
  engine.togglePause();
  engine.tick(t0 + 351_000);
  engine.tick(t0 + 352_000); // 일시정지 2초 -> 마감 t0 + 652s로 연장
  engine.togglePause();
  assert.equal(engine.useCure(h4.id, t0 + 651_500).ok, true);
  assert.equal(getHostPlayer(h4.id).role, 'human', '일시정지 시간만큼 치료 제한 시간이 연장되어야 합니다');

  // 2라운드 생존용 터치 (h2-h3, h1-h4)
  const r2a = engine.requestTouch(h2.id, getTouchCode(h3.id), t0 + 360_000);
  if (r2a.ok) engine.respondTouch(h3.id, r2a.request.id, true, t0 + 360_000);
  const r2b = engine.requestTouch(h1.id, getTouchCode(h4.id), t0 + 660_000);
  if (r2b.ok) engine.respondTouch(h4.id, r2b.request.id, true, t0 + 660_000);

  engine.advancePhase(); // R3 active (생존: h1, h2, h3, h4 = 4명)
  assert.deepEqual(engine.getBoardView().liveCounts, { humanCount: 4, zombieCount: 26 });
  const r3Board = engine.getBoardView();
  assert.ok(r3Board.allTouches.some((t) => t.round === 1), '3라운드에서도 1라운드 터치 기록이 유지되어야 합니다');
  assert.ok(r3Board.allTouches.some((t) => t.round === 2), '3라운드에서도 2라운드 터치 기록이 유지되어야 합니다');

  // 10. 3라운드 진행 및 GAME_OVER 최종 정체·승점 일괄 공개 검증
  const r3a = engine.requestTouch(h1.id, getTouchCode(h3.id), t0 + 700_000);
  if (r3a.ok) engine.respondTouch(h3.id, r3a.request.id, true, t0 + 700_000);
  const r3b = engine.requestTouch(h2.id, getTouchCode(h4.id), t0 + 700_000);
  if (r3b.ok) engine.respondTouch(h4.id, r3b.request.id, true, t0 + 700_000);
  engine.advancePhase(); // GAME_OVER

  assert.equal(engine.getPhase(), 'GAME_OVER');
  const finalBoard = engine.getBoardView();
  assert.equal(finalBoard.winners?.winningTeam, 'human');
  assert.equal(finalBoard.winners?.totalHumansLeft, 4);
  assert.ok(finalBoard.infectionHistory?.some((e) => e.toId === h2.id && e.cured === true));

  const h1FinalView = engine.getPlayerView(h1.id).me!;
  const h5FinalView = engine.getPlayerView(h5.id).me!;
  assert.equal(h1FinalView.role, 'human');
  assert.equal(h1FinalView.score, 3);
  assert.equal(h5FinalView.role, 'zombie', '게임 종료 시에는 감염된 h5도 실제 좀비 정체가 공개되어야 합니다');
  assert.equal(typeof h5FinalView.score, 'number');

  // 11. 전원 좀비 조기 종료(좀비 팀 승리) 검증
  const e2 = new ZombieGameEngine();
  e2.updateConfig({ initialZombies: 1, totalRounds: 3, minTouchesPerRound: 1 });
  const pA = e2.joinPlayer('A');
  const pB = e2.joinPlayer('B');
  const pC = e2.joinPlayer('C');
  assert.ok(pA.ok && pB.ok && pC.ok);
  e2.startGame();
  e2.advancePhase(); // R1 active
  e2.advancePhase(); // R1 end (모두 미터치 좀비화 -> GAME_OVER)
  assert.equal(e2.getPhase(), 'GAME_OVER');
  assert.equal(e2.getBoardView().winners?.winningTeam, 'zombie');

  console.log('[OK] All ZombieGameEngine unit tests passed!');
}

runTests();
