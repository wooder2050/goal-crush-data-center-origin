'use client';

import { useState } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useGoalQuery } from '@/hooks/useGoalQuery';
import { useHashTab } from '@/hooks/useHashTab';
import type { MatchWithTeams } from '@/lib/types';

import {
  type ActionSourceType,
  getMatchActionSourcesPrisma,
  getMatchRatingsPrisma,
  getMatchXtRatingsPrisma,
} from '../../api-prisma';
import type { RecordSourceState } from './RecordSourceSwitch';
import LineupsTab from './tabs/LineupsTab';
import RatingsTab from './tabs/RatingsTab';
import StatsTab from './tabs/StatsTab';
import SummaryTab from './tabs/SummaryTab';

interface MatchDetailTabsProps {
  match: MatchWithTeams;
}

export default function MatchDetailTabs({ match }: MatchDetailTabsProps) {
  const hasScore = match.home_score != null && match.away_score != null;
  const hasTeams = match.home_team_id != null && match.away_team_id != null;
  const { tab, onTabChange } = useHashTab('summary');

  const { data: ratingsData } = useGoalQuery(
    getMatchRatingsPrisma,
    [match.match_id],
    { enabled: hasScore && hasTeams }
  );
  const { data: xtRatingsData } = useGoalQuery(
    getMatchXtRatingsPrisma,
    [match.match_id],
    { enabled: hasScore && hasTeams }
  );

  // 직접 기록/AI 기록 전환 — 통계·평점 탭이 같은 선택을 공유
  const { data: sources } = useGoalQuery(
    getMatchActionSourcesPrisma,
    [match.match_id],
    { enabled: hasScore && hasTeams }
  );
  const hasAi = (sources?.ai_count ?? 0) > 0;
  const hasManual = (sources?.manual_count ?? 0) > 0;
  const [pickedSource, setPickedSource] = useState<ActionSourceType | null>(
    null
  );
  const recordSource: RecordSourceState = {
    source: hasAi ? (pickedSource ?? (hasManual ? 'MANUAL' : 'AI')) : undefined,
    sources,
    onSourceChange: setPickedSource,
  };

  // AI 기록만 있는 경기도 평점 탭(선수별 상세 통계)을 보여 준다
  const hasRatings =
    (ratingsData?.ratings && ratingsData.ratings.length > 0) ||
    (xtRatingsData?.ratings && xtRatingsData.ratings.length > 0) ||
    hasAi;

  const completedTabs = [
    { value: 'summary', label: '요약' },
    { value: 'lineups', label: '라인업' },
    { value: 'stats', label: '통계' },
    ...(hasTeams && hasRatings ? [{ value: 'ratings', label: '평점' }] : []),
  ];

  const previewTabs = [
    { value: 'summary', label: '프리뷰' },
    { value: 'lineups', label: '라인업' },
    { value: 'stats', label: '맞대결' },
  ];

  const tabs = hasScore ? completedTabs : previewTabs;

  return (
    <Tabs value={tab} onValueChange={onTabChange} className="mt-4">
      <TabsList className="sticky top-0 z-10 w-full justify-start gap-0 rounded-none border-b border-gray-200 bg-white p-0">
        {tabs.map((t) => (
          <TabsTrigger
            key={t.value}
            value={t.value}
            className="relative min-h-[44px] flex-1 rounded-none bg-transparent px-4 text-sm font-medium text-gray-400 shadow-none hover:text-gray-900 data-[state=active]:bg-transparent data-[state=active]:text-gray-900 data-[state=active]:shadow-none data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:bottom-0 data-[state=active]:after:h-0.5 data-[state=active]:after:bg-gray-900 data-[state=active]:after:content-['']"
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {/* 요약 탭은 항상 마운트 — 탭을 오갈 때 요약 안 광고를 다시 요청하지 않도록.
          (useHashTab은 첫 렌더가 항상 summary라 요약 데이터 조회는 원래도 먼저 실행됨) */}
      <TabsContent
        value="summary"
        forceMount
        className="mt-4 data-[state=inactive]:hidden"
      >
        <SummaryTab match={match} />
      </TabsContent>

      <TabsContent value="lineups" className="mt-4">
        <LineupsTab match={match} />
      </TabsContent>

      <TabsContent value="stats" className="mt-4">
        <StatsTab match={match} recordSource={recordSource} />
      </TabsContent>

      {hasScore && hasTeams && (
        <TabsContent value="ratings" className="mt-4">
          <RatingsTab match={match} recordSource={recordSource} />
        </TabsContent>
      )}
    </Tabs>
  );
}
