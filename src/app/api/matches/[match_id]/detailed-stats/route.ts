import { NextRequest, NextResponse } from 'next/server';

import { buildDetailedStatsFromActions } from '@/features/matches/server/action-detailed-stats';
import { parseActionSource } from '@/features/matches/server/action-source';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/matches/[match_id]/detailed-stats?source=AI - 특정 경기의 상세 통계 조회 (public)
export async function GET(
  request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    const matchId = parseInt(params.match_id);

    if (isNaN(matchId)) {
      return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
    }

    // ?source=AI: AI 플레이 기록으로 계산한 통계(운영자 상세 기록과 따로)
    const source = parseActionSource(
      new URL(request.url).searchParams.get('source')
    );
    if (source === 'AI') {
      return NextResponse.json(
        await buildDetailedStatsFromActions(matchId, 'AI')
      );
    }

    // 상세 통계 목록 조회
    const detailedStats = await prisma.playerMatchDetailedStats.findMany({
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
      orderBy: [{ team_id: 'asc' }, { player_id: 'asc' }],
    });

    return NextResponse.json(detailedStats);
  } catch (error) {
    console.error('Failed to fetch detailed stats:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch detailed stats',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
