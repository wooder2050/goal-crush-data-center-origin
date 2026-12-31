import { NextRequest, NextResponse } from 'next/server';

import { getPlayerAiSummary } from '@/features/players/ai-records-server';

export const dynamic = 'force-dynamic';

// GET /api/stats/player-ai-summary?player_id= - 선수 상세 카드에 「AI 기록」 탭을 보일지 판단하는 요약
export async function GET(request: NextRequest) {
  const param = new URL(request.url).searchParams.get('player_id') ?? '';
  if (!/^\d{1,9}$/.test(param)) {
    return NextResponse.json({ error: 'Invalid player_id' }, { status: 400 });
  }
  try {
    return NextResponse.json(await getPlayerAiSummary(Number(param)));
  } catch (error) {
    console.error('Error fetching player AI summary:', error);
    return NextResponse.json(
      { error: 'Failed to fetch player AI summary' },
      { status: 500 }
    );
  }
}
