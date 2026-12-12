import { NextRequest, NextResponse } from 'next/server';

import {
  loadManualDetailedStats,
  rateDetailedStats,
} from '@/features/matches/server/stat-ratings';
import { requireAdminAuth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// POST /api/admin/matches/[match_id]/ratings - 평점 계산 후 DB 저장
export async function POST(
  _request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    // 관리자 권한 확인
    await requireAdminAuth();

    const matchId = parseInt(params.match_id);

    if (isNaN(matchId)) {
      return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
    }

    const match = await prisma.match.findUnique({
      where: { match_id: matchId },
      select: { match_id: true },
    });
    if (!match) {
      return NextResponse.json({ error: 'Match not found' }, { status: 404 });
    }

    const detailedStats = await loadManualDetailedStats(matchId);

    if (detailedStats.length === 0) {
      // 상세 통계가 없으면 기존 캐시도 정리
      await prisma.playerMatchRating.deleteMany({
        where: { match_id: matchId },
      });
      return NextResponse.json({
        match_id: matchId,
        ratings: [],
        message: '상세 통계 데이터가 없습니다.',
      });
    }

    const ratings = await rateDetailedStats(matchId, detailedStats);

    // 기존 평점 삭제 + 새로 저장을 하나의 트랜잭션으로 처리
    await prisma.$transaction([
      prisma.playerMatchRating.deleteMany({
        where: { match_id: matchId },
      }),
      ...ratings.map((r) =>
        prisma.playerMatchRating.create({
          data: {
            match_id: matchId,
            player_id: r.player_id,
            team_id: r.team_id,
            rating: r.rating,
            breakdown: r.breakdown,
          },
        })
      ),
    ]);

    return NextResponse.json({
      match_id: matchId,
      ratings,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === '인증이 필요합니다' ||
        error.message === '관리자 권한이 필요합니다')
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: error.message === '인증이 필요합니다' ? 401 : 403 }
      );
    }

    console.error('Failed to generate match ratings:', error);
    return NextResponse.json(
      { error: 'Failed to generate match ratings' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/matches/[match_id]/ratings - 저장된 평점 삭제
export async function DELETE(
  _request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    // 관리자 권한 확인
    await requireAdminAuth();

    const matchId = parseInt(params.match_id);

    if (isNaN(matchId)) {
      return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
    }

    const deleted = await prisma.playerMatchRating.deleteMany({
      where: { match_id: matchId },
    });

    return NextResponse.json({
      success: true,
      deleted_count: deleted.count,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === '인증이 필요합니다' ||
        error.message === '관리자 권한이 필요합니다')
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: error.message === '인증이 필요합니다' ? 401 : 403 }
      );
    }

    console.error('Failed to delete match ratings:', error);
    return NextResponse.json(
      { error: 'Failed to delete match ratings' },
      { status: 500 }
    );
  }
}
