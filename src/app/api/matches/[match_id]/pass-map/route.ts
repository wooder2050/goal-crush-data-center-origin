import { NextRequest, NextResponse } from 'next/server';

import { parseActionSource } from '@/features/matches/server/action-source';
import { buildMatchPassMap } from '@/features/matches/server/pass-map';

export const dynamic = 'force-dynamic';

// GET /api/matches/[match_id]/pass-map?source= - 패스 네트워크 (public)
export async function GET(
  request: NextRequest,
  { params }: { params: { match_id: string } }
) {
  try {
    const matchId = parseInt(params.match_id, 10);

    if (isNaN(matchId)) {
      return NextResponse.json(
        { error: '유효하지 않은 경기 ID입니다.' },
        { status: 400 }
      );
    }

    // ?source=MANUAL|AI — 없으면 대표 기록(직접 기록 우선)
    const source = parseActionSource(
      new URL(request.url).searchParams.get('source')
    );
    const result = await buildMatchPassMap(matchId, source);
    return NextResponse.json(result);
  } catch (error) {
    console.error('패스맵 조회 오류:', error);
    return NextResponse.json(
      { error: '패스맵 데이터를 불러오지 못했습니다.' },
      { status: 500 }
    );
  }
}
