import { prisma } from '@/lib/prisma';

import type { ActionSourceValue } from './action-source';

/**
 * 플레이 기록(match_actions)으로 선수별 상세 통계를 계산한다 — AI 기록 탭의 팀 통계 비교·점유율용.
 * 모양은 player_match_detailed_stats 응답과 같다(화면 컴포넌트를 그대로 쓰도록).
 *
 * - 패스: 운영자 상세 기록처럼 킥인·코너킥·프리킥·골킥·골키퍼 배급까지 포함
 * - 키패스: 받기·드리블 다음 같은 팀 슛으로 이어진 패스
 * - 점유 시간: 같은 팀 플레이가 이어지는 동안의 시간(한 번에 최대 8초)을 공을 가진 선수에게.
 *   AI 기록은 time_seconds가 실제 경기 시간이라 계산할 수 있다(직접 기록은 순번이라 쓰지 않음).
 */
const PASS_LIKE = new Set([
  'PASS',
  'CROSS',
  'KICK_IN',
  'CORNER_KICK',
  'FREE_KICK',
  'GOAL_KICK',
  'KEEPER_THROW',
]);
const SHOT_LIKE = new Set(['SHOT', 'FREE_KICK', 'PENALTY_KICK']);
const POSSESSION_CAP_SECONDS = 8;

export async function buildDetailedStatsFromActions(
  matchId: number,
  source: ActionSourceValue
) {
  const actions = await prisma.matchAction.findMany({
    where: { match_id: matchId, source },
    include: {
      player: {
        select: {
          player_id: true,
          name: true,
          jersey_number: true,
          profile_image_url: true,
        },
      },
      team: { select: { team_id: true, team_name: true } },
    },
    orderBy: [
      { period_id: 'asc' },
      { time_seconds: 'asc' },
      { action_index: 'asc' },
    ],
  });

  type Row = ReturnType<typeof emptyRow>;
  function emptyRow(a: (typeof actions)[number]) {
    return {
      detailed_stat_id: -a.player_id,
      match_id: matchId,
      player_id: a.player_id,
      team_id: a.team_id,
      passes: 0,
      passes_completed: 0,
      pass_accuracy: null as number | null,
      key_passes: 0,
      shots: 0,
      shots_on_target: 0,
      shot_accuracy: null as number | null,
      saves: 0,
      goals_conceded: 0,
      gk_throws: 0,
      gk_throws_completed: 0,
      tackles: 0,
      tackles_won: 0,
      interceptions: 0,
      clearances: 0,
      dribbles: 0,
      free_kicks: 0,
      free_kick_goals: 0,
      throw_ins: 0,
      corner_kicks: 0,
      penalty_goals: 0,
      penalty_misses: 0,
      penalty_saves: 0,
      own_goals: 0,
      goals: 0,
      assists: 0,
      yellow_cards: 0,
      red_cards: 0,
      fouls: 0,
      possession_time: 0,
      player: a.player,
      team: a.team,
    };
  }

  const rows = new Map<string, Row>();
  const rowOf = (a: (typeof actions)[number]) => {
    const key = `${a.team_id}:${a.player_id}`;
    let row = rows.get(key);
    if (!row) {
      row = emptyRow(a);
      rows.set(key, row);
    }
    return row;
  };

  actions.forEach((a, i) => {
    const row = rowOf(a);
    const ok = a.result === 'SUCCESS';
    const goal = a.result === 'GOAL';
    const next = actions[i + 1];
    const sameTeamNext =
      next && next.period_id === a.period_id && next.team_id === a.team_id;

    if (PASS_LIKE.has(a.action_type) && !goal) {
      row.passes += 1;
      if (ok) row.passes_completed += 1;
      // 키패스: 받은 선수의 받기·드리블 뒤 같은 팀 슛으로 이어진 패스
      if (ok) {
        for (let j = i + 1; j < actions.length; j += 1) {
          const n = actions[j];
          if (n.period_id !== a.period_id || n.team_id !== a.team_id) break;
          if (n.action_type === 'RECEIVE' || n.action_type === 'DRIBBLE') {
            continue;
          }
          if (SHOT_LIKE.has(n.action_type) && n.player_id !== a.player_id) {
            row.key_passes += 1;
          }
          break;
        }
      }
    }
    // 프리킥은 골이 된 것만 슛으로(나머지는 패스로 셈)
    if (
      SHOT_LIKE.has(a.action_type) &&
      (a.action_type !== 'FREE_KICK' || goal)
    ) {
      row.shots += 1;
      if (ok || goal) row.shots_on_target += 1;
    }
    if (goal) {
      row.goals += 1;
      if (a.action_type === 'FREE_KICK') row.free_kick_goals += 1;
      if (a.action_type === 'PENALTY_KICK') row.penalty_goals += 1;
      // 어시스트: 같은 팀 바로 앞 패스가 성공해 이 선수에게 온 경우(사이에 받기만 허용)
      for (let j = i - 1; j >= 0; j -= 1) {
        const p = actions[j];
        if (p.period_id !== a.period_id || p.team_id !== a.team_id) break;
        if (p.action_type === 'RECEIVE' || p.action_type === 'DRIBBLE')
          continue;
        if (
          PASS_LIKE.has(p.action_type) &&
          p.result === 'SUCCESS' &&
          p.player_id !== a.player_id
        ) {
          rowOf(p).assists += 1;
        }
        break;
      }
    }
    if (a.result === 'OWN_GOAL') row.own_goals += 1;
    if (a.action_type === 'PENALTY_KICK' && a.result === 'FAIL') {
      row.penalty_misses += 1;
    }
    switch (a.action_type) {
      case 'KEEPER_SAVE':
        if (ok) row.saves += 1;
        else row.goals_conceded += 1;
        break;
      case 'KEEPER_THROW':
        row.gk_throws += 1;
        if (ok) row.gk_throws_completed += 1;
        break;
      case 'TACKLE':
        row.tackles += 1;
        if (ok) row.tackles_won += 1;
        break;
      case 'INTERCEPTION':
        row.interceptions += 1;
        break;
      case 'CLEARANCE':
        row.clearances += 1;
        break;
      case 'DRIBBLE':
        if (ok) row.dribbles += 1;
        break;
      case 'FREE_KICK':
        row.free_kicks += 1;
        break;
      case 'KICK_IN':
        row.throw_ins += 1;
        break;
      case 'CORNER_KICK':
        row.corner_kicks += 1;
        break;
      case 'FOUL':
        row.fouls += 1;
        break;
      case 'CARD':
        if (a.result === 'YELLOW_CARD') row.yellow_cards += 1;
        if (a.result === 'RED_CARD') row.red_cards += 1;
        break;
    }

    // 점유: 다음 플레이도 같은 팀이면 그 사이 시간을 지금 선수에게
    if (source === 'AI' && sameTeamNext) {
      const dt = next.time_seconds - a.time_seconds;
      if (dt > 0) row.possession_time += Math.min(dt, POSSESSION_CAP_SECONDS);
    }
  });

  return Array.from(rows.values())
    .map((r) => ({
      ...r,
      possession_time: Math.round(r.possession_time),
      pass_accuracy:
        r.passes > 0
          ? Math.round((r.passes_completed / r.passes) * 1000) / 10
          : null,
      shot_accuracy:
        r.shots > 0
          ? Math.round((r.shots_on_target / r.shots) * 1000) / 10
          : null,
    }))
    .sort((a, b) => a.team_id - b.team_id || a.player_id - b.player_id);
}
