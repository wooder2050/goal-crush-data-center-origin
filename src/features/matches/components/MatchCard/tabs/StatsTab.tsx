'use client';

import { usePrefetchQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { GoalWrapper } from '@/common/GoalWrapper';
import { goalQueryOptions, useGoalQuery } from '@/hooks/useGoalQuery';
import type { MatchWithTeams } from '@/lib/types';

import {
  type ActionSourceType,
  getCoachHeadToHeadListByMatchIdPrisma,
  getHeadToHeadByMatchIdPrisma,
  getHeadToHeadListByMatchIdPrisma,
  getMatchActionSourcesPrisma,
  getMatchDetailedStatsPrisma,
} from '../../../api-prisma';
import HeadToHeadOrTeamStatsSection, {
  GoalkeeperStatsSectionIfNoDetailedStats,
} from '../HeadToHeadOrTeamStatsSection';
import HeadToHeadSectionSkeleton from '../HeadToHeadSectionSkeleton';
import MatchGoalkeeperStatsSectionSkeleton from '../MatchGoalkeeperStatsSectionSkeleton';
import PassMapSection from '../PassMapSection';

const SOURCE_TABS: { value: ActionSourceType; label: string }[] = [
  { value: 'MANUAL', label: '직접 기록' },
  { value: 'AI', label: 'AI 기록' },
];

/** 직접 기록과 AI 기록 중 무엇으로 볼지 — AI 기록이 있는 경기에만 */
function SourceSwitch({
  value,
  onChange,
  hasManual,
  aiModels,
  aiReviewed,
}: {
  value: ActionSourceType;
  onChange: (v: ActionSourceType) => void;
  hasManual: boolean;
  aiModels: string[];
  aiReviewed: boolean;
}) {
  const tabs = hasManual
    ? SOURCE_TABS
    : SOURCE_TABS.filter((t) => t.value === 'AI');
  return (
    <div className="space-y-1.5">
      <div
        role="tablist"
        aria-label="기록 출처"
        className="inline-flex rounded-md bg-gray-100 p-0.5"
      >
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={value === t.value}
            onClick={() => onChange(t.value)}
            className={`min-h-[36px] rounded px-3 text-sm font-medium transition-colors ${
              value === t.value
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-gray-500">
        {value === 'AI'
          ? `AI(${aiModels.join(', ') || '모델 미상'})가 경기 영상을 보고 기록한 플레이로 계산했습니다(${aiReviewed ? '운영자 검수 완료' : '운영자 검수 전'}). 점유율은 같은 팀 플레이가 이어진 시간으로 추정한 값입니다.`
          : '운영자가 방송 화면을 보고 직접 기록한 값입니다.'}
      </p>
    </div>
  );
}

export default function StatsTab({ match }: { match: MatchWithTeams }) {
  const hasScore = match.home_score != null && match.away_score != null;
  const hasTeams = match.home_team_id != null && match.away_team_id != null;

  // 탭을 여는 즉시 병렬로 요청 시작 — 상세 통계 응답을 기다린 뒤 맞대결을 부르던 2단계 대기 제거.
  // (상세 통계가 있는 경기에선 맞대결 응답은 캐시에만 남고 쓰이지 않음 — 요청 몇 건 비용)
  const id = match.match_id;
  usePrefetchQuery(goalQueryOptions(getMatchDetailedStatsPrisma, [id]));
  usePrefetchQuery(goalQueryOptions(getHeadToHeadByMatchIdPrisma, [id]));
  usePrefetchQuery(
    goalQueryOptions(getHeadToHeadListByMatchIdPrisma, [id, 'prev'])
  );
  usePrefetchQuery(
    goalQueryOptions(getCoachHeadToHeadListByMatchIdPrisma, [id, 'prev'])
  );

  // AI 기록이 있으면 직접 기록/AI 기록 전환(팀 통계 비교·점유율·패스 네트워크가 함께 바뀜)
  const { data: sources } = useGoalQuery(getMatchActionSourcesPrisma, [id], {
    enabled: hasScore && hasTeams,
  });
  const hasAi = (sources?.ai_count ?? 0) > 0;
  const hasManual = (sources?.manual_count ?? 0) > 0;
  const [picked, setPicked] = useState<ActionSourceType | null>(null);
  const source: ActionSourceType | undefined = hasAi
    ? (picked ?? (hasManual ? 'MANUAL' : 'AI'))
    : undefined;

  return (
    <div className="space-y-3 sm:space-y-4">
      {source && sources && (
        <SourceSwitch
          value={source}
          onChange={setPicked}
          hasManual={hasManual}
          aiModels={Array.from(new Set(sources.ai_runs.map((r) => r.model)))}
          aiReviewed={
            sources.ai_runs.length > 0 &&
            sources.ai_runs.every((r) => r.is_reviewed)
          }
        />
      )}

      {hasTeams && (
        <GoalWrapper fallback={<HeadToHeadSectionSkeleton />}>
          <HeadToHeadOrTeamStatsSection
            matchId={match.match_id}
            homeTeamId={match.home_team_id!}
            awayTeamId={match.away_team_id!}
            homeTeamName={match.home_team?.team_name || '홈팀'}
            awayTeamName={match.away_team?.team_name || '원정팀'}
            homeTeamLogo={match.home_team?.logo}
            awayTeamLogo={match.away_team?.logo}
            homeScore={match.home_score}
            awayScore={match.away_score}
            homeTeamPrimaryColor={match.home_team?.primary_color || '#000000'}
            homeTeamSecondaryColor={
              match.home_team?.secondary_color || '#FFFFFF'
            }
            awayTeamPrimaryColor={match.away_team?.primary_color || '#6B7280'}
            awayTeamSecondaryColor={
              match.away_team?.secondary_color || '#FFFFFF'
            }
            source={source}
          />
        </GoalWrapper>
      )}

      {hasScore && source !== 'AI' && (
        <GoalWrapper fallback={<MatchGoalkeeperStatsSectionSkeleton />}>
          <GoalkeeperStatsSectionIfNoDetailedStats matchId={match.match_id} />
        </GoalWrapper>
      )}

      {hasScore && hasTeams && (
        <PassMapSection
          matchId={match.match_id}
          homeTeamId={match.home_team_id!}
          source={source}
        />
      )}
    </div>
  );
}
