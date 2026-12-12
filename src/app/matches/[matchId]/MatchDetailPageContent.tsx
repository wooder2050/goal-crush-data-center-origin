'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

import { ShareButtons } from '@/components/ShareButtons';
import { Section } from '@/components/ui';
import { ChannelVideoCard } from '@/features/channel-videos';
import DetailMatchCard from '@/features/matches/components/MatchCard/DetailMatchCard';
import MatchSidebar from '@/features/matches/components/MatchCard/MatchSidebar';
import { buildMatchSeo } from '@/features/matches/match-seo';
import type {
  InitialMatchDetailData,
  MatchRecordCoverage,
} from '@/features/matches/server';

/** 상세 기록이 있는 경기에만, 등록된 건수와 누가 기록했는지를 사실 그대로 표시 */
function RecordCoverageNote({ coverage }: { coverage: MatchRecordCoverage }) {
  const {
    detailedStatsPlayers,
    actions,
    ratedPlayers,
    aiActions,
    aiModels,
    aiReviewed,
  } = coverage;
  if (detailedStatsPlayers === 0 && actions === 0 && ratedPlayers === 0) {
    return null;
  }
  const manualActions = actions - aiActions;
  // 직접 기록과 AI 기록이 함께 있으면 두 기록을 따로 센다(합치면 같은 플레이가 두 번 셈)
  const both = manualActions > 0 && aiActions > 0;
  const parts = [
    detailedStatsPlayers > 0 && `선수 ${detailedStatsPlayers}명 상세 통계`,
    both
      ? `플레이 직접 기록 ${manualActions.toLocaleString('ko-KR')}건 · AI 기록 ${aiActions.toLocaleString('ko-KR')}건`
      : actions > 0 && `플레이 ${actions.toLocaleString('ko-KR')}건`,
    ratedPlayers > 0 && `평점 ${ratedPlayers}명`,
  ].filter(Boolean);
  const aiLabel = `AI(${aiModels.join(', ') || '모델 미상'})`;
  const aiNote = aiReviewed ? '운영자 검수 완료' : '운영자 검수 전';
  const sentences: string[] = [];
  if (aiActions === 0) {
    sentences.push(
      '상세 통계·플레이는 운영자가 방송 화면을 보고 직접 기록했습니다.'
    );
  } else {
    sentences.push(
      manualActions === 0
        ? `플레이는 ${aiLabel}가 경기 영상을 보고 기록했습니다(${aiNote}).`
        : `플레이는 운영자 직접 기록과, 같은 경기를 ${aiLabel}가 영상을 보고 따로 기록한 것(${aiNote})이 함께 있습니다. 통계 탭에서 직접 기록과 AI 기록을 골라 볼 수 있고, 평점은 직접 기록 기준입니다.`
    );
    if (detailedStatsPlayers > 0) {
      sentences.push('상세 통계는 운영자가 직접 기록했습니다.');
    }
  }
  if (ratedPlayers > 0) sentences.push('평점은 이 기록으로 계산한 값입니다.');
  return (
    <p className="mt-3 text-xs text-gray-400">
      상세 기록: {parts.join(' · ')} — {sentences.join(' ')}
    </p>
  );
}

interface MatchDetailPageContentProps {
  matchId: string;
  initialData: InitialMatchDetailData;
}

export default function MatchDetailPageContent({
  matchId,
  initialData,
}: MatchDetailPageContentProps) {
  const id = Number(matchId);
  const match = initialData.match;
  const homeTeam = match.home_team?.team_name || '홈팀';
  const awayTeam = match.away_team?.team_name || '원정팀';
  const hasScore = match.home_score !== null && match.away_score !== null;
  // 메타 title과 같은 결과 문구 — 검색 결과와 본문 제목이 같은 결과를 말하도록
  const { heading } = buildMatchSeo({
    homeTeamName: homeTeam,
    awayTeamName: awayTeam,
    seasonName: match.season?.season_name ?? '',
    status: match.status ?? null,
    matchDate: match.match_date ?? null,
    isDateConfirmed: match.is_date_confirmed ?? true,
    homeScore: match.home_score,
    awayScore: match.away_score,
    penaltyHomeScore: match.penalty_home_score ?? null,
    penaltyAwayScore: match.penalty_away_score ?? null,
    scorers: [],
  });
  const shareTitle = hasScore
    ? `${homeTeam} vs ${awayTeam} ${match.home_score}:${match.away_score}`
    : `${homeTeam} vs ${awayTeam}`;

  return (
    <main className="min-h-screen bg-white">
      <Section padding="sm">
        <div className="mx-auto max-w-5xl">
          {match.season_id && (
            <Link
              href={`/seasons/${match.season_id}`}
              className="mb-3 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {match.season?.season_name || '시즌 목록'}
            </Link>
          )}
          <div className="mb-4 flex items-start justify-between gap-3">
            <h1 className="text-lg font-bold text-gray-900 sm:text-2xl">
              {heading}
            </h1>
            <ShareButtons
              title={`${shareTitle} | 골때녀 데이터센터`}
              description={
                hasScore
                  ? `경기 결과 ${match.home_score}:${match.away_score}`
                  : undefined
              }
              contentType="match"
              itemId={matchId}
            />
          </div>
          {!Number.isFinite(id) ? (
            <div className="rounded-md border p-6">
              <div className="animate-pulse space-y-3">
                <div className="h-6 w-40 rounded bg-gray-200" />
                <div className="h-24 rounded bg-gray-100" />
              </div>
            </div>
          ) : (
            <div className="lg:grid lg:grid-cols-[1fr_300px] lg:gap-6">
              <div className="min-w-0">
                <DetailMatchCard
                  matchId={id}
                  initialMatch={initialData.match}
                />
                <RecordCoverageNote coverage={initialData.recordCoverage} />
                {/* 이 경기 유튜브 영상·쇼츠 (channel_videos.match_id) — 없으면 렌더링 안 함 */}
                <ChannelVideoCard
                  matchId={id}
                  heading="이 경기 영상"
                  format="long"
                  className="mt-4"
                />
                <ChannelVideoCard
                  matchId={id}
                  heading="이 경기 쇼츠"
                  className="mt-4"
                />
              </div>
              <aside className="hidden lg:block">
                <div className="sticky top-4 space-y-4">
                  <MatchSidebar
                    match={initialData.match}
                    recentSeasonMatches={initialData.recentSeasonMatches}
                  />
                </div>
              </aside>
            </div>
          )}
        </div>
      </Section>
    </main>
  );
}
