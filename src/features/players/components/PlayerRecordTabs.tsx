'use client';

import { useState } from 'react';

import type { ActionSourceType } from '@/features/matches/api-prisma';
import RecordSourceSwitch from '@/features/matches/components/MatchCard/RecordSourceSwitch';
import type { getPlayerAiSummary } from '@/features/players/ai-records-server';
import { useGoalQuery } from '@/hooks/useGoalQuery';

export type PlayerAiSummary = Awaited<ReturnType<typeof getPlayerAiSummary>>;

async function fetchPlayerAiSummary(
  playerId: number
): Promise<PlayerAiSummary> {
  const res = await fetch(`/api/stats/player-ai-summary?player_id=${playerId}`);
  if (!res.ok) throw new Error('Failed to fetch player AI summary');
  return res.json();
}
fetchPlayerAiSummary.queryKey = 'player-ai-summary';

/**
 * 선수 상세 카드 하나의 기록 출처 상태.
 * 카드마다 따로 고른다 — 위쪽 카드 높이가 함께 바뀌어 화면이 튀지 않게.
 */
export function usePlayerRecordSource(
  playerId: number,
  /** 이 카드에 보여 줄 AI 기록·직접 기록이 있는지 */
  has: (s: PlayerAiSummary) => { ai: boolean; manual: boolean }
) {
  const [chosen, setChosen] = useState<ActionSourceType | null>(null);
  const { data: summary } = useGoalQuery(fetchPlayerAiSummary, [playerId], {
    staleTime: 5 * 60 * 1000,
  });
  const { ai, manual } = summary ? has(summary) : { ai: false, manual: true };
  const source: ActionSourceType = ai
    ? (chosen ?? (manual ? 'MANUAL' : 'AI'))
    : 'MANUAL';

  return {
    source,
    setSource: setChosen,
    /** 이 카드에 AI 탭이 있으면 요약, 없으면 null(원래 화면 그대로) */
    summary: ai && summary ? summary : null,
    hasManual: manual,
  };
}

/**
 * 경기·시즌을 바꾸는 동안은 이전 값을 흐리게 두되, 출처를 바꿀 때는 비운다
 * — AI 탭 아래에 직접 기록 숫자가 잠깐이라도 보이지 않게. 쿼리 인자의 마지막이 출처여야 한다.
 */
export function isSameSource(
  prevQuery: { queryKey: readonly unknown[] } | undefined,
  source: ActionSourceType
) {
  return String(prevQuery?.queryKey[1]).endsWith(`"${source}"]`);
}

/** 카드 머리말 아래 한 줄: [직접 기록 | AI 기록] 전환과 안내. AI 기록이 없으면 아무것도 그리지 않는다. */
export default function PlayerRecordTabs({
  record,
  onChange,
  manualNote,
  aiNote,
}: {
  record: ReturnType<typeof usePlayerRecordSource>;
  onChange?: () => void;
  manualNote: string;
  aiNote: string;
}) {
  if (!record.summary) return null;
  return (
    <div className="border-b border-gray-100 px-4 py-3 sm:px-6">
      <RecordSourceSwitch
        source={record.source}
        sources={{
          manual_count: record.hasManual ? 1 : 0,
          ai_runs: record.summary.ai_runs,
        }}
        onSourceChange={(v) => {
          if (v === record.source) return;
          record.setSource(v);
          onChange?.();
        }}
        manualNote={manualNote}
        aiNote={aiNote}
      />
    </div>
  );
}

/** AI 탭의 값을 불러오는 중이거나 없을 때 — 카드와 탭은 남겨 다시 돌아갈 수 있게 */
export function RecordTabMessage({ isLoading }: { isLoading: boolean }) {
  return (
    <p
      role="status"
      className="flex min-h-[200px] items-center justify-center px-6 text-center text-[14px] text-gray-500"
    >
      {isLoading
        ? '기록을 불러오는 중입니다.'
        : '기록이 없거나 불러오지 못했습니다.'}
    </p>
  );
}
