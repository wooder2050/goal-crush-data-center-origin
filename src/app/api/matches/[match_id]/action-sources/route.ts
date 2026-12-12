import { NextRequest, NextResponse } from 'next/server';

import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/matches/[match_id]/action-sources - 플레이 기록 출처별(직접/AI) 건수·종류별 합계 (public)
export async function GET(
  _request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    if (!/^\d+$/.test(params.match_id)) {
      return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
    }
    const matchId = Number(params.match_id);

    const [grouped, runs] = await Promise.all([
      prisma.matchAction.groupBy({
        by: ['source', 'team_id', 'action_type', 'result'],
        where: { match_id: matchId },
        _count: { _all: true },
      }),
      prisma.actionRecordingRun.findMany({
        where: { match_id: matchId, match_actions: { some: {} } },
        select: { model: true, is_reviewed: true, action_count: true },
        orderBy: { run_id: 'asc' },
      }),
    ]);

    const summary = grouped.map((g) => ({
      source: g.source,
      team_id: g.team_id,
      action_type: g.action_type,
      result: g.result,
      total: g._count._all,
    }));
    const count = (source: string) =>
      summary
        .filter((s) => s.source === source)
        .reduce((acc, s) => acc + s.total, 0);

    return NextResponse.json({
      match_id: matchId,
      manual_count: count('MANUAL'),
      ai_count: count('AI'),
      ai_runs: runs,
      summary,
    });
  } catch (error) {
    console.error('Failed to fetch action sources:', error);
    return NextResponse.json(
      { error: 'Failed to fetch action sources' },
      { status: 500 }
    );
  }
}
