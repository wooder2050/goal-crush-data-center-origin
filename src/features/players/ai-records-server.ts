import { unstable_cache } from 'next/cache';

import { calculateMatchXtRatings } from '@/features/matches/lib/xT/calculateXtRating';
import { buildDetailedStatsFromActions } from '@/features/matches/server/action-detailed-stats';
import { rateDetailedStats } from '@/features/matches/server/stat-ratings';
import { getMainPosition } from '@/lib/player-stats-utils';
import { prisma } from '@/lib/prisma';

/**
 * 선수 상세 「AI 기록」 탭용 계산.
 * 경기 상세의 AI 탭과 같은 함수로 계산하고 DB에는 저장하지 않는다 — 직접 기록 통계·평점과 섞이지 않게.
 */

const CACHE_SECONDS = 10 * 60;

type AiMatchRef = { match_id: number; version: string };

/** AI 기록이 있는 경기와 캐시 판별값(기록을 다시 넣으면 run_id가 바뀐다) */
async function findAiMatches(where: {
  player_id?: number;
  season_id?: number;
  match_ids?: number[];
}): Promise<AiMatchRef[]> {
  const runs = await prisma.actionRecordingRun.findMany({
    where: {
      ...(where.match_ids ? { match_id: { in: where.match_ids } } : {}),
      ...(where.season_id != null
        ? { match: { season_id: where.season_id } }
        : {}),
      match_actions: {
        some: {
          source: 'AI',
          ...(where.player_id != null ? { player_id: where.player_id } : {}),
        },
      },
    },
    select: { run_id: true, match_id: true },
    orderBy: { run_id: 'asc' },
  });
  const byMatch = new Map<number, number[]>();
  for (const r of runs) {
    byMatch.set(r.match_id, [...(byMatch.get(r.match_id) ?? []), r.run_id]);
  }
  return Array.from(byMatch, ([match_id, ids]) => ({
    match_id,
    version: ids.join('-'),
  }));
}

function getAiMatchStats({ match_id, version }: AiMatchRef) {
  return unstable_cache(
    () => buildDetailedStatsFromActions(match_id, 'AI'),
    ['ai-match-stats', String(match_id), version],
    { revalidate: CACHE_SECONDS }
  )();
}

function getAiMatchRatings(ref: AiMatchRef) {
  return unstable_cache(
    async () => {
      const stats = await getAiMatchStats(ref);
      const [rated, xt] = await Promise.all([
        rateDetailedStats(ref.match_id, stats),
        calculateMatchXtRatings(ref.match_id, 'AI'),
      ]);
      const pick = (r: { player_id: number; team_id: number }) => ({
        match_id: ref.match_id,
        player_id: r.player_id,
        team_id: r.team_id,
      });
      return {
        ratings: rated.map((r) => ({ ...pick(r), rating: r.rating })),
        xtRatings: xt.map((r) => ({ ...pick(r), xt_rating: r.xt_rating })),
      };
    },
    ['ai-match-ratings', String(ref.match_id), ref.version],
    { revalidate: CACHE_SECONDS }
  )();
}

/** 선수 상세 카드들이 AI 탭을 보일지 정하는 데 쓰는 요약 */
export async function getPlayerAiSummary(playerId: number) {
  const [runs, passCounts, manualStats] = await Promise.all([
    prisma.actionRecordingRun.findMany({
      where: { match_actions: { some: { source: 'AI', player_id: playerId } } },
      select: {
        run_id: true,
        model: true,
        is_reviewed: true,
        match: { select: { season_id: true } },
      },
      orderBy: { run_id: 'desc' },
    }),
    prisma.matchAction.groupBy({
      by: ['source'],
      where: { player_id: playerId, action_type: 'PASS' },
      _count: { _all: true },
    }),
    prisma.playerMatchDetailedStats.count({ where: { player_id: playerId } }),
  ]);
  const passes = (source: 'MANUAL' | 'AI') =>
    passCounts.find((c) => c.source === source)?._count._all ?? 0;
  return {
    ai_runs: runs.map(({ model, is_reviewed }) => ({ model, is_reviewed })),
    ai_season_ids: Array.from(
      new Set(runs.map((r) => r.match.season_id).filter((id) => id != null))
    ) as number[],
    ai_pass_count: passes('AI'),
    manual_pass_count: passes('MANUAL'),
    manual_stats_count: manualStats,
  };
}

/** 이 선수의 AI 기록이 있는 경기 번호 */
export async function getPlayerAiMatchIds(playerId: number) {
  return (await findAiMatches({ player_id: playerId })).map((m) => m.match_id);
}

/** 경기들의 AI 상세 통계와 평점(팀 내 순위를 낼 수 있게 경기의 모든 선수) */
export async function loadAiMatchLog(matchIds: number[]) {
  if (matchIds.length === 0) return { stats: [], ratings: [], xtRatings: [] };
  const refs = await findAiMatches({ match_ids: matchIds });
  const [stats, rated] = await Promise.all([
    Promise.all(refs.map(getAiMatchStats)),
    Promise.all(refs.map(getAiMatchRatings)),
  ]);
  return {
    stats: stats.flat(),
    ratings: rated.flatMap((r) => r.ratings),
    xtRatings: rated.flatMap((r) => r.xtRatings),
  };
}

export async function getPlayerAiSeasons(playerId: number) {
  const ids = await getPlayerAiMatchIds(playerId);
  if (ids.length === 0) return [];
  return prisma.$queryRaw<
    Array<{ season_id: number; season_name: string; match_count: number }>
  >`
    SELECT s.season_id, s.season_name, COUNT(*)::int as match_count
    FROM matches m
    JOIN seasons s ON m.season_id = s.season_id
    WHERE m.match_id = ANY(${ids})
    GROUP BY s.season_id, s.season_name
    ORDER BY s.season_id DESC
  `;
}

const SUM_FIELDS = [
  'goals',
  'assists',
  'shots',
  'shots_on_target',
  'passes',
  'passes_completed',
  'key_passes',
  'tackles',
  'tackles_won',
  'interceptions',
  'clearances',
  'dribbles',
  'fouls',
  'yellow_cards',
  'red_cards',
  'saves',
  'goals_conceded',
  'corner_kicks',
  'free_kicks',
  'penalty_goals',
  'penalty_misses',
  'penalty_saves',
  'possession_time',
  'gk_throws',
  'gk_throws_completed',
] as const;

type SeasonTotals = Record<(typeof SUM_FIELDS)[number], number> & {
  player_id: number;
  matches: number;
  pass_accuracy: number;
  shot_accuracy: number;
};

const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

/** 한 시즌의 AI 기록 경기만 선수별로 합산. 비교 대상도 AI 기록이 있는 선수뿐이다. */
export async function loadAiSeasonStats(playerId: number, seasonId: number) {
  const refs = await findAiMatches({ season_id: seasonId });
  const [statsByMatch, lineups] = await Promise.all([
    Promise.all(refs.map(getAiMatchStats)),
    prisma.playerMatchStats.findMany({
      where: { match_id: { in: refs.map((r) => r.match_id) } },
      select: { match_id: true, player_id: true, position: true },
    }),
  ]);
  const rows = statsByMatch.flat();

  const totals = new Map<number, SeasonTotals>();
  for (const row of rows) {
    let t = totals.get(row.player_id);
    if (!t) {
      t = {
        player_id: row.player_id,
        matches: 0,
        pass_accuracy: 0,
        shot_accuracy: 0,
        ...(Object.fromEntries(SUM_FIELDS.map((f) => [f, 0])) as Record<
          (typeof SUM_FIELDS)[number],
          number
        >),
      };
      totals.set(row.player_id, t);
    }
    t.matches += 1;
    for (const f of SUM_FIELDS) t[f] += row[f];
  }
  const league = Array.from(totals.values());
  for (const t of league) {
    t.pass_accuracy = percent(t.passes_completed, t.passes);
    t.shot_accuracy = percent(t.shots_on_target, t.shots);
  }

  const gkMatches = new Set(
    lineups
      .filter((l) => l.position === 'GK')
      .map((l) => `${l.match_id}:${l.player_id}`)
  );
  return {
    player: totals.get(playerId) ?? null,
    league,
    goalkeeperIds: Array.from(
      new Set(
        lineups
          .filter((l) => l.position === 'GK' && l.player_id != null)
          .map((l) => l.player_id!)
      )
    ),
    /** AI 기록이 있는 경기들에서 가장 많이 뛴 포지션 */
    mainPosition: getMainPosition(
      lineups.filter(
        (l) =>
          l.player_id === playerId &&
          rows.some(
            (r) => r.match_id === l.match_id && r.player_id === playerId
          )
      )
    ),
    /** 골키퍼로 나와 AI 기록상 실점이 없는 경기 */
    cleanSheets: rows.filter(
      (r) =>
        r.player_id === playerId &&
        gkMatches.has(`${r.match_id}:${r.player_id}`) &&
        r.goals_conceded === 0
    ).length,
    matchIds: rows
      .filter((r) => r.player_id === playerId)
      .map((r) => r.match_id),
  };
}
