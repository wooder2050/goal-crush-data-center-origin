import { NextRequest, NextResponse } from 'next/server';

import { buildDetailedStatsFromActions } from '@/features/matches/server/action-detailed-stats';
import { parseActionSource } from '@/features/matches/server/action-source';
import { rateDetailedStats } from '@/features/matches/server/stat-ratings';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/matches/[match_id]/ratings?source=AI - DB에 저장된 평점 조회 (public)
// source=AI: AI 플레이로 계산한 상세 통계에 같은 공식을 적용해 그 자리에서 계산(저장 안 함 — 랭킹·평균에 섞이지 않게)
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
      const aiStats = await buildDetailedStatsFromActions(matchId, 'AI');
      const ratings =
        aiStats.length > 0 ? await rateDetailedStats(matchId, aiStats) : [];
      return NextResponse.json({ match_id: matchId, source: 'AI', ratings });
    }

    const cachedRatings = await prisma.playerMatchRating.findMany({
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
      orderBy: { rating: 'desc' },
    });

    if (cachedRatings.length === 0) {
      return NextResponse.json({ match_id: matchId, ratings: [] });
    }

    // 포지션, 골, 어시스트, 카드 정보는 player_match_stats에서 조회
    const basicStats = await prisma.playerMatchStats.findMany({
      where: { match_id: matchId },
      select: {
        player_id: true,
        position: true,
        goals: true,
        assists: true,
        yellow_cards: true,
        red_cards: true,
      },
    });
    const basicStatsMap = new Map(
      basicStats
        .filter((bs) => bs.player_id != null)
        .map((bs) => [bs.player_id!, bs])
    );

    const ratings = cachedRatings.map((cr) => {
      const basic = basicStatsMap.get(cr.player_id);
      return {
        player_id: cr.player_id,
        team_id: cr.team_id,
        player_name: cr.player.name,
        jersey_number: cr.player.jersey_number,
        profile_image_url: cr.player.profile_image_url,
        team_name: cr.team.team_name,
        position: basic?.position ?? 'FW',
        goals: basic?.goals ?? 0,
        assists: basic?.assists ?? 0,
        yellow_cards: basic?.yellow_cards ?? 0,
        red_cards: basic?.red_cards ?? 0,
        rating: cr.rating,
        breakdown: cr.breakdown as Record<string, number>,
      };
    });

    return NextResponse.json({ match_id: matchId, ratings });
  } catch (error) {
    console.error('Failed to fetch match ratings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch match ratings' },
      { status: 500 }
    );
  }
}
