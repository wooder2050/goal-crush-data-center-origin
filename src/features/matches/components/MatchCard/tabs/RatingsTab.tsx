'use client';

import { GoalWrapper } from '@/common/GoalWrapper';
import type { MatchWithTeams } from '@/lib/types';

import MatchDetailedStatsSection from '../MatchDetailedStatsSection';
import MatchDetailedStatsSectionSkeleton from '../MatchDetailedStatsSectionSkeleton';
import MatchPlayerRatingsSection from '../MatchPlayerRatingsSection';
import RecordSourceSwitch, {
  type RecordSourceState,
} from '../RecordSourceSwitch';

export default function RatingsTab({
  match,
  recordSource,
}: {
  match: MatchWithTeams;
  /** 직접 기록/AI 기록 전환 — AI 기록이면 평점·선수별 상세 통계 모두 AI 기록으로 계산 */
  recordSource: RecordSourceState;
}) {
  const hasScore = match.home_score != null && match.away_score != null;
  const hasTeams = match.home_team_id != null && match.away_team_id != null;

  if (!hasScore || !hasTeams) return null;

  return (
    <div className="space-y-4">
      <RecordSourceSwitch
        {...recordSource}
        aiNote="평점(스탯·xT)도 이 AI 기록으로 계산한 값이며, 파워 랭킹·선수 평균 평점에는 넣지 않습니다."
      />

      {/* key로 출처마다 새로 그림 — 평점 종류 선택(스탯/xT) 상태가 다른 출처로 넘어가지 않게 */}
      <GoalWrapper
        fallback={null}
        key={`ratings-${recordSource.source ?? 'default'}`}
      >
        <MatchPlayerRatingsSection
          matchId={match.match_id}
          homeTeamId={match.home_team_id!}
          awayTeamId={match.away_team_id!}
          homeTeamName={match.home_team?.team_name || '홈팀'}
          awayTeamName={match.away_team?.team_name || '원정팀'}
          homeTeamLogo={match.home_team?.logo}
          awayTeamLogo={match.away_team?.logo}
          source={recordSource.source}
        />
      </GoalWrapper>

      <GoalWrapper fallback={<MatchDetailedStatsSectionSkeleton />}>
        <MatchDetailedStatsSection
          matchId={match.match_id}
          homeTeamId={match.home_team_id!}
          awayTeamId={match.away_team_id!}
          homeTeamName={match.home_team?.team_name || '홈팀'}
          awayTeamName={match.away_team?.team_name || '원정팀'}
          homeTeamLogo={match.home_team?.logo}
          awayTeamLogo={match.away_team?.logo}
          variant="player-stats"
          source={recordSource.source}
          homeTeamPrimaryColor={match.home_team?.primary_color || '#000000'}
          homeTeamSecondaryColor={match.home_team?.secondary_color || '#FFFFFF'}
          awayTeamPrimaryColor={match.away_team?.primary_color || '#6B7280'}
          awayTeamSecondaryColor={match.away_team?.secondary_color || '#FFFFFF'}
        />
      </GoalWrapper>
    </div>
  );
}
