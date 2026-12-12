import { NextRequest, NextResponse } from 'next/server';

import { calculateMatchXtRatings } from '@/features/matches/lib/xT/calculateXtRating';
import { parseActionSource } from '@/features/matches/server/action-source';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/matches/[match_id]/xt-ratings?source=AI - xT 평점 조회 (public)
// source=AI: AI 플레이 기록으로 그 자리에서 계산(저장 안 함)
export async function GET(
  request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    if (!/^\d+$/.test(params.match_id)) {
      return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
    }
    const matchId = Number(params.match_id);

    if (
      parseActionSource(new URL(request.url).searchParams.get('source')) ===
      'AI'
    ) {
      const hasAi = await prisma.matchAction.findFirst({
        where: { match_id: matchId, source: 'AI' },
        select: { action_id: true },
      });
      if (!hasAi) {
        return NextResponse.json({
          match_id: matchId,
          source: 'AI',
          ratings: [],
        });
      }
      const results = await calculateMatchXtRatings(matchId, 'AI');
      const [players, teams, positions] = await Promise.all([
        prisma.player.findMany({
          where: { player_id: { in: results.map((r) => r.player_id) } },
          select: {
            player_id: true,
            name: true,
            jersey_number: true,
            profile_image_url: true,
          },
        }),
        prisma.team.findMany({
          where: {
            team_id: { in: Array.from(new Set(results.map((r) => r.team_id))) },
          },
          select: { team_id: true, team_name: true },
        }),
        prisma.playerMatchStats.findMany({
          where: { match_id: matchId },
          select: { player_id: true, position: true },
        }),
      ]);
      const playerMap = new Map(players.map((p) => [p.player_id, p]));
      const teamMap = new Map(teams.map((t) => [t.team_id, t.team_name]));
      const posMap = new Map(
        positions
          .filter((p) => p.player_id != null)
          .map((p) => [p.player_id!, p.position])
      );
      const ratings = results
        .map((r) => {
          const p = playerMap.get(r.player_id);
          return {
            player_id: r.player_id,
            team_id: r.team_id,
            player_name: p?.name ?? '',
            jersey_number: p?.jersey_number ?? null,
            profile_image_url: p?.profile_image_url ?? null,
            team_name: teamMap.get(r.team_id) ?? '',
            position: posMap.get(r.player_id) ?? 'FW',
            xt_rating: r.xt_rating,
            total_xt: r.total_xt,
            offensive_xt: r.offensive_xt,
            defensive_xt: r.defensive_xt,
            actions_count: r.actions_count,
            breakdown: r.breakdown,
          };
        })
        .sort((a, b) => b.xt_rating - a.xt_rating);
      return NextResponse.json({ match_id: matchId, source: 'AI', ratings });
    }

    const ratings = await prisma.playerMatchXtRating.findMany({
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
          select: { team_id: true, team_name: true },
        },
      },
      orderBy: { xt_rating: 'desc' },
    });

    if (ratings.length === 0) {
      return NextResponse.json({ match_id: matchId, ratings: [] });
    }

    // 포지션 정보 추가
    const basicStats = await prisma.playerMatchStats.findMany({
      where: { match_id: matchId },
      select: { player_id: true, position: true },
    });
    const posMap = new Map(
      basicStats
        .filter((bs) => bs.player_id != null)
        .map((bs) => [bs.player_id!, bs.position])
    );

    const enriched = ratings.map((r) => ({
      player_id: r.player_id,
      team_id: r.team_id,
      player_name: r.player.name,
      jersey_number: r.player.jersey_number,
      profile_image_url: r.player.profile_image_url,
      team_name: r.team.team_name,
      position: posMap.get(r.player_id) ?? 'FW',
      xt_rating: r.xt_rating,
      total_xt: r.total_xt,
      offensive_xt: r.offensive_xt,
      defensive_xt: r.defensive_xt,
      actions_count: r.actions_count,
      breakdown: r.breakdown,
    }));

    return NextResponse.json({ match_id: matchId, ratings: enriched });
  } catch (error) {
    console.error('Failed to fetch xT ratings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch xT ratings' },
      { status: 500 }
    );
  }
}
