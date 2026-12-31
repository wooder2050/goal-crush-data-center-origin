import { NextRequest, NextResponse } from 'next/server';

import { parseActionSource } from '@/features/matches/server/action-source';
import {
  getPlayerAiMatchIds,
  loadAiMatchLog,
} from '@/features/players/ai-records-server';
import { determineMatchResult } from '@/lib/player-stats-utils';
import { prisma } from '@/lib/prisma';
import { rankWithinGroup, type TeamRank } from '@/lib/team-rank';

export const dynamic = 'force-dynamic';

// GET /api/stats/player-match-log?player_id=&cursor=&source=AI
// source=AI: AI 기록이 있는 경기만, 기록·평점도 AI 플레이로 계산(저장 안 함)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const playerIdParam = searchParams.get('player_id');
    const limitParam = searchParams.get('limit');
    const cursorParam = searchParams.get('cursor'); // "ISO날짜|match_id" 형태

    if (!playerIdParam) {
      return NextResponse.json(
        { error: 'player_id is required' },
        { status: 400 }
      );
    }

    const playerId = parseInt(playerIdParam, 10);
    if (isNaN(playerId)) {
      return NextResponse.json({ error: 'Invalid player_id' }, { status: 400 });
    }

    const isAi = parseActionSource(searchParams.get('source')) === 'AI';
    const aiWhere = isAi
      ? { match_id: { in: await getPlayerAiMatchIds(playerId) } }
      : null;

    const parsedLimit = limitParam ? parseInt(limitParam, 10) : NaN;
    const limit = isNaN(parsedLimit)
      ? 10
      : Math.min(50, Math.max(1, parsedLimit));

    // 커서 조건 구성
    let cursorWhere = {};
    if (cursorParam) {
      const [dateStr, idStr] = cursorParam.split('|');
      const cursorDate = new Date(dateStr);
      const cursorId = parseInt(idStr, 10);
      if (isNaN(cursorId) || isNaN(cursorDate.getTime())) {
        return NextResponse.json(
          { error: 'Invalid cursor format' },
          { status: 400 }
        );
      }
      // match_date DESC, match_id DESC 기준 커서
      cursorWhere = {
        OR: [
          { match: { match_date: { lt: cursorDate } } },
          {
            match: { match_date: cursorDate },
            match_id: { lt: cursorId },
          },
        ],
      };
    }

    const baseWhere = {
      player_id: playerId,
      minutes_played: { gt: 0 },
      AND: [cursorWhere, aiWhere ?? {}],
    };

    // 총 경기 수 + 경기 로그를 병렬 조회
    const [totalCount, matchStats] = await Promise.all([
      prisma.playerMatchStats.count({
        where: {
          player_id: playerId,
          minutes_played: { gt: 0 },
          ...aiWhere,
        },
      }),
      prisma.playerMatchStats.findMany({
        where: baseWhere,
        select: {
          match_id: true,
          team_id: true,
          goals: true,
          assists: true,
          minutes_played: true,
          position: true,
          card_type: true,
          match: {
            select: {
              match_date: true,
              home_team_id: true,
              away_team_id: true,
              home_score: true,
              away_score: true,
              penalty_home_score: true,
              penalty_away_score: true,
              season: { select: { season_name: true } },
              home_team: {
                select: { team_id: true, team_name: true, logo: true },
              },
              away_team: {
                select: { team_id: true, team_name: true, logo: true },
              },
            },
          },
        },
        orderBy: [{ match: { match_date: 'desc' } }, { match_id: 'desc' }],
        take: limit + 1, // +1로 다음 페이지 존재 여부 확인
      }),
    ]);

    const hasNext = matchStats.length > limit;
    const pageItems = hasNext ? matchStats.slice(0, limit) : matchStats;

    // 평점 조회 (해당 경기들)
    const matchIds = pageItems
      .map((m) => m.match_id)
      .filter((id): id is number => id != null);
    // 팀 내 순위 계산을 위해 해당 경기들의 전체 평점을 한 번에 조회
    const ai = isAi ? await loadAiMatchLog(matchIds) : null;
    const [ratings, xtRatings] = ai
      ? [ai.ratings, ai.xtRatings]
      : await Promise.all([
          prisma.playerMatchRating.findMany({
            where: { match_id: { in: matchIds } },
            select: {
              match_id: true,
              team_id: true,
              player_id: true,
              rating: true,
            },
          }),
          prisma.playerMatchXtRating.findMany({
            where: { match_id: { in: matchIds } },
            select: {
              match_id: true,
              team_id: true,
              player_id: true,
              xt_rating: true,
            },
          }),
        ]);

    // 이 선수의 경기별 평점과 팀 내 순위
    const buildRankMap = (
      rows: Array<{
        match_id: number;
        team_id: number;
        player_id: number;
        value: number;
      }>
    ) => {
      const map = new Map<number, { value: number; rank: TeamRank }>();
      for (const mine of rows) {
        if (mine.player_id !== playerId) continue;
        const group = rows
          .filter(
            (r) => r.match_id === mine.match_id && r.team_id === mine.team_id
          )
          .map((r) => ({ id: r.player_id, value: r.value }));
        const rank = rankWithinGroup(group).get(playerId);
        if (rank) map.set(mine.match_id, { value: mine.value, rank });
      }
      return map;
    };
    const ratingMap = buildRankMap(
      ratings.map((r) => ({ ...r, value: r.rating }))
    );
    const xtRatingMap = buildRankMap(
      xtRatings.map((r) => ({ ...r, value: r.xt_rating }))
    );

    const aiStatsMap = new Map(
      ai?.stats
        .filter((s) => s.player_id === playerId)
        .map((s) => [s.match_id, s])
    );

    const items = pageItems.map((ms) => {
      const m = ms.match!;
      const aiStats =
        ms.match_id != null ? aiStatsMap.get(ms.match_id) : undefined;
      const isHome = ms.team_id === m.home_team_id;
      const opponent = isHome ? m.away_team : m.home_team;

      const result = determineMatchResult({
        isHome,
        homeScore: m.home_score,
        awayScore: m.away_score,
        penaltyHomeScore: m.penalty_home_score,
        penaltyAwayScore: m.penalty_away_score,
      });

      return {
        match_id: ms.match_id,
        date: m.match_date,
        season: m.season?.season_name ?? null,
        opponent_name: opponent?.team_name ?? '-',
        opponent_logo: opponent?.logo ?? null,
        result,
        home_score: m.home_score,
        away_score: m.away_score,
        penalty_home_score: m.penalty_home_score,
        penalty_away_score: m.penalty_away_score,
        goals: (ai ? aiStats?.goals : ms.goals) ?? 0,
        assists: (ai ? aiStats?.assists : ms.assists) ?? 0,
        yellow_card: ai
          ? (aiStats?.yellow_cards ?? 0)
          : ms.card_type === 'yellow'
            ? 1
            : 0,
        red_card: ai
          ? (aiStats?.red_cards ?? 0)
          : ms.card_type === 'red'
            ? 1
            : 0,
        rating:
          ms.match_id != null
            ? (ratingMap.get(ms.match_id)?.value ?? null)
            : null,
        rating_rank:
          ms.match_id != null
            ? (ratingMap.get(ms.match_id)?.rank ?? null)
            : null,
        xt_rating:
          ms.match_id != null
            ? (xtRatingMap.get(ms.match_id)?.value ?? null)
            : null,
      };
    });

    // 다음 페이지 커서
    const lastItem = pageItems[pageItems.length - 1];
    const nextCursor =
      hasNext && lastItem?.match?.match_date && lastItem.match_id
        ? `${new Date(lastItem.match.match_date).toISOString()}|${lastItem.match_id}`
        : null;

    return NextResponse.json({
      items,
      limit,
      total: totalCount,
      nextCursor,
      hasNext,
    });
  } catch (error) {
    console.error('Error fetching player match log:', error);
    return NextResponse.json(
      { error: 'Failed to fetch match log' },
      { status: 500 }
    );
  }
}
