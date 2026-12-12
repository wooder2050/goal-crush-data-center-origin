import { prisma } from '@/lib/prisma';

import {
  calculateMatchRating,
  type PlayerMatchRatingInput,
} from '../lib/calculateMatchRating';

/**
 * 스탯 평점: 선수별 상세 통계 → calculateMatchRating.
 * 운영자 상세 기록(관리자 화면에서 계산·저장)과 AI 플레이로 계산한 상세 통계(화면을 열 때 계산)가 같은 공식을 쓴다.
 */
type DetailedStatForRating = {
  player_id: number;
  team_id: number;
  player: {
    name: string;
    jersey_number: number | null;
    profile_image_url: string | null;
  };
  team: { team_name: string };
  goals: number | null;
  assists: number | null;
  yellow_cards: number | null;
  red_cards: number | null;
  penalty_goals: number | null;
  penalty_misses: number | null;
  penalty_saves: number | null;
  own_goals: number | null;
  passes: number | null;
  passes_completed: number | null;
  pass_accuracy: number | null;
  key_passes: number | null;
  shots: number | null;
  shots_on_target: number | null;
  shot_accuracy: number | null;
  saves: number | null;
  goals_conceded: number | null;
  gk_throws: number | null;
  gk_throws_completed: number | null;
  interceptions: number | null;
  clearances: number | null;
  dribbles: number | null;
  fouls: number | null;
};

/** 운영자 상세 기록(player_match_detailed_stats) */
export function loadManualDetailedStats(matchId: number) {
  return prisma.playerMatchDetailedStats.findMany({
    where: { match_id: matchId },
    include: {
      player: {
        select: {
          player_id: true,
          name: true,
          jersey_number: true,
          profile_image_url: true,
        },
      },
      team: {
        select: {
          team_id: true,
          team_name: true,
        },
      },
    },
  });
}

export async function rateDetailedStats(
  matchId: number,
  detailedStats: DetailedStatForRating[]
) {
  // 경기 정보 (무실점 판정용)
  const match = await prisma.match.findUnique({
    where: { match_id: matchId },
    select: {
      match_id: true,
      home_team_id: true,
      away_team_id: true,
      home_score: true,
      away_score: true,
    },
  });

  if (!match) throw new Error(`Match ${matchId} not found`);

  const basicStats = await prisma.playerMatchStats.findMany({
    where: { match_id: matchId },
    select: {
      player_id: true,
      team_id: true,
      position: true,
      secondary_position: true,
      position_change_minute: true,
      minutes_played: true,
      yellow_cards: true,
      red_cards: true,
    },
  });

  // 기본 스탯에서 position, minutes_played 매핑
  const basicStatsMap = new Map<
    number,
    {
      position: string;
      secondary_position: string | null;
      position_change_minute: number | null;
      minutes_played: number | null;
      yellow_cards: number;
      red_cards: number;
    }
  >();
  for (const bs of basicStats) {
    if (bs.player_id != null) {
      basicStatsMap.set(bs.player_id, {
        position: bs.position ?? 'FW',
        secondary_position: bs.secondary_position ?? null,
        position_change_minute: bs.position_change_minute ?? null,
        minutes_played: bs.minutes_played ?? null,
        yellow_cards: bs.yellow_cards ?? 0,
        red_cards: bs.red_cards ?? 0,
      });
    }
  }

  const ratings = detailedStats
    .map((ds) => {
      const basic = basicStatsMap.get(ds.player_id) ?? {
        position: 'FW',
        secondary_position: null,
        position_change_minute: null,
        minutes_played: null,
        yellow_cards: 0,
        red_cards: 0,
      };

      // 무실점 판정: 해당 선수 팀이 실점하지 않았는지
      const isHomeTeam = ds.team_id === match.home_team_id;
      const teamConceded = isHomeTeam
        ? (match.away_score ?? 0)
        : (match.home_score ?? 0);
      const isCleanSheet = teamConceded === 0;

      // 승패 판정
      let matchResult: 'win' | 'draw' | 'loss' | null = null;
      if (match.home_score != null && match.away_score != null) {
        if (match.home_score === match.away_score) {
          matchResult = 'draw';
        } else {
          const teamWon = isHomeTeam
            ? match.home_score > match.away_score
            : match.away_score > match.home_score;
          matchResult = teamWon ? 'win' : 'loss';
        }
      }

      const input: PlayerMatchRatingInput = {
        position: basic.position,
        secondary_position: basic.secondary_position,
        position_change_minute: basic.position_change_minute,
        goals: ds.goals ?? 0,
        assists: ds.assists ?? 0,
        yellow_cards: ds.yellow_cards ?? basic.yellow_cards,
        red_cards: ds.red_cards ?? basic.red_cards,
        penalty_goals: ds.penalty_goals ?? 0,
        penalty_misses: ds.penalty_misses ?? 0,
        penalty_saves: ds.penalty_saves ?? 0,
        own_goals: ds.own_goals ?? 0,
        minutes_played: basic.minutes_played,
        passes: ds.passes ?? 0,
        passes_completed: ds.passes_completed ?? 0,
        pass_accuracy: ds.pass_accuracy,
        key_passes: ds.key_passes ?? 0,
        shots: ds.shots ?? 0,
        shots_on_target: ds.shots_on_target ?? 0,
        shot_accuracy: ds.shot_accuracy,
        saves: ds.saves ?? 0,
        goals_conceded: ds.goals_conceded ?? 0,
        gk_throws: ds.gk_throws ?? 0,
        gk_throws_completed: ds.gk_throws_completed ?? 0,
        interceptions: ds.interceptions ?? 0,
        clearances: ds.clearances ?? 0,
        dribbles: ds.dribbles ?? 0,
        fouls: ds.fouls ?? 0,
        isCleanSheet,
        matchResult,
      };

      const result = calculateMatchRating(input);

      return {
        player_id: ds.player_id,
        team_id: ds.team_id,
        player_name: ds.player.name,
        jersey_number: ds.player.jersey_number,
        profile_image_url: ds.player.profile_image_url,
        team_name: ds.team.team_name,
        position: basic.position,
        goals: ds.goals ?? 0,
        assists: ds.assists ?? 0,
        yellow_cards: ds.yellow_cards ?? basic.yellow_cards,
        red_cards: ds.red_cards ?? basic.red_cards,
        rating: result.rating,
        breakdown: result.breakdown,
      };
    })
    .filter((r) => r.rating > 0); // 미출전 선수 제외

  ratings.sort((a, b) => b.rating - a.rating);
  return ratings;
}
