'use client';

import { useSuspenseQueries } from '@tanstack/react-query';
import { useState } from 'react';

import { GoalWrapper } from '@/common/GoalWrapper';
import { Card, CardContent } from '@/components/ui/card';
import { PassMap } from '@/features/event-actions/components/PassMap';
import { ACTION_TYPE_INFO } from '@/features/event-actions/constants';
import { goalQueryOptions, useGoalSuspenseQuery } from '@/hooks/useGoalQuery';

import {
  type ActionSourceType,
  getMatchActionSourcesPrisma,
  getMatchPassMapBySourcePrisma,
  getMatchPassMapPrisma,
  type MatchActionSources,
  type TeamPassNetworkData,
} from '../../api-prisma';

const SOURCE_LABEL: Record<ActionSourceType, string> = {
  MANUAL: '운영자 직접 기록',
  AI: 'AI 기록',
};

function hasPasses(data: TeamPassNetworkData[] | undefined) {
  return !!data && data.some((team) => team.total_passes > 0);
}

function sortHomeFirst(data: TeamPassNetworkData[], homeTeamId: number) {
  return [...data].sort((a, b) => {
    const aIsHome = a.team_id === homeTeamId;
    const bIsHome = b.team_id === homeTeamId;
    if (aIsHome && !bIsHome) return -1;
    if (!aIsHome && bIsHome) return 1;
    return 0;
  });
}

function TeamPassMapCard({
  teamData,
  homeTeamId,
  badge,
}: {
  teamData: TeamPassNetworkData;
  homeTeamId: number;
  badge?: string;
}) {
  return (
    <Card className="h-full p-1 sm:p-1">
      <CardContent className="px-1 py-2 sm:px-2 sm:py-3">
        {badge && (
          <p className="mb-1 px-1 text-[11px] font-medium text-gray-500">
            {badge}
          </p>
        )}
        <PassMap
          players={teamData.players}
          connections={teamData.connections}
          teamId={teamData.team_id}
          teamName={teamData.team_name}
          totalPasses={teamData.total_passes}
          successPasses={teamData.success_passes}
          primaryColor={teamData.primary_color}
          secondaryColor={teamData.secondary_color}
          isHomeTeam={teamData.team_id === homeTeamId}
        />
      </CardContent>
    </Card>
  );
}

function TeamPassMapGrid({
  data,
  homeTeamId,
}: {
  data: TeamPassNetworkData[];
  homeTeamId: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {sortHomeFirst(data, homeTeamId).map((teamData) => (
        <TeamPassMapCard
          key={teamData.team_id}
          teamData={teamData}
          homeTeamId={homeTeamId}
        />
      ))}
    </div>
  );
}

function SectionHeader({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-semibold text-gray-900">🔗 패스 네트워크</h3>
      {children ?? (
        <span className="rounded bg-gray-100 px-2 py-0.5 text-[10px] text-gray-400">
          SPADL 이벤트 데이터 기반
        </span>
      )}
    </div>
  );
}

/** 기록이 한 가지뿐인 경기: 원래 화면 그대로 */
function SingleSourcePassMap({
  matchId,
  homeTeamId,
}: {
  matchId: number;
  homeTeamId: number;
}) {
  const { data } = useGoalSuspenseQuery(getMatchPassMapPrisma, [matchId]) as {
    data: TeamPassNetworkData[];
  };
  if (!hasPasses(data)) return null;
  return (
    <div className="mt-4 space-y-4">
      <SectionHeader />
      <TeamPassMapGrid data={data} homeTeamId={homeTeamId} />
    </div>
  );
}

type ViewMode = 'both' | ActionSourceType;

const MODES: { value: ViewMode; label: string }[] = [
  { value: 'both', label: '함께 보기' },
  { value: 'MANUAL', label: '직접 기록' },
  { value: 'AI', label: 'AI 기록' },
];

// 비교표에 보일 순서
const COMPARE_TYPES = [
  'PASS',
  'RECEIVE',
  'SHOT',
  'DRIBBLE',
  'INTERCEPTION',
  'TACKLE',
  'CLEARANCE',
  'KICK_IN',
  'CORNER_KICK',
  'FREE_KICK',
  'KEEPER_SAVE',
  'KEEPER_CLAIM',
  'KEEPER_THROW',
  'FOUL',
  'BAD_TOUCH',
];

function CompareTable({
  sources,
  teams,
}: {
  sources: MatchActionSources;
  teams: { team_id: number; team_name: string }[];
}) {
  const get = (source: ActionSourceType, teamId: number, type?: string) =>
    sources.summary
      .filter(
        (s) =>
          s.source === source &&
          s.team_id === teamId &&
          (type === undefined || s.action_type === type)
      )
      .reduce(
        (acc, s) => ({
          total: acc.total + s.total,
          success:
            acc.success +
            (s.result === 'SUCCESS' || s.result === 'GOAL' ? s.total : 0),
          goals: acc.goals + (s.result === 'GOAL' ? s.total : 0),
        }),
        { total: 0, success: 0, goals: 0 }
      );
  const types = COMPARE_TYPES.filter((t) =>
    sources.summary.some((s) => s.action_type === t && s.total > 0)
  );

  const rows: { label: string; cell: (s: ActionSourceType, t: number) => React.ReactNode }[] =
    [
      { label: '전체 플레이', cell: (s, t) => String(get(s, t).total) },
      ...types.map((type) => ({
        label: ACTION_TYPE_INFO[type as keyof typeof ACTION_TYPE_INFO]?.label ?? type,
        cell: (s: ActionSourceType, t: number) => {
          const v = get(s, t, type);
          if (type === 'PASS' && v.total > 0) {
            return (
              <>
                {v.total}
                <span className="block text-[10px] text-gray-400">
                  성공 {Math.round((v.success / v.total) * 100)}%
                </span>
              </>
            );
          }
          return String(v.total);
        },
      })),
      { label: '골(자책골 제외)', cell: (s, t) => String(get(s, t).goals) },
    ];

  return (
    <Card className="p-0">
      <CardContent className="overflow-x-auto p-2 sm:p-3">
        <table className="w-full min-w-[320px] text-xs">
          <thead>
            <tr className="text-gray-500">
              <th className="px-1 py-1 text-left font-medium" rowSpan={2}>
                항목
              </th>
              {teams.map((t) => (
                <th
                  key={t.team_id}
                  colSpan={2}
                  className="border-l border-gray-100 px-1 py-1 text-center font-semibold text-gray-700"
                >
                  {t.team_name}
                </th>
              ))}
            </tr>
            <tr className="text-[11px] text-gray-400">
              {teams.map((t) => (
                <th key={t.team_id} colSpan={2} className="p-0">
                  <div className="grid grid-cols-2 border-l border-gray-100">
                    <span className="px-1 py-0.5 text-center font-normal">
                      직접
                    </span>
                    <span className="px-1 py-0.5 text-center font-normal">
                      AI
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-gray-100">
                <td className="whitespace-nowrap px-1 py-1 text-gray-600">
                  {row.label}
                </td>
                {teams.map((t) => (
                  <td key={t.team_id} colSpan={2} className="p-0">
                    <div className="grid grid-cols-2 border-l border-gray-100 tabular-nums">
                      <span className="px-1 py-1 text-center text-gray-900">
                        {row.cell('MANUAL', t.team_id)}
                      </span>
                      <span className="px-1 py-1 text-center text-indigo-700">
                        {row.cell('AI', t.team_id)}
                      </span>
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/** 직접 기록과 AI 기록이 함께 있는 경기: 나란히 보여 주고, 하나만 골라 볼 수도 있게 */
function BothSourcesPassMap({
  matchId,
  homeTeamId,
  sources,
}: {
  matchId: number;
  homeTeamId: number;
  sources: MatchActionSources;
}) {
  const [mode, setMode] = useState<ViewMode>('both');
  const [{ data: manual }, { data: ai }] = useSuspenseQueries({
    queries: [
      goalQueryOptions(getMatchPassMapBySourcePrisma, [
        { matchId, source: 'MANUAL' },
      ]),
      goalQueryOptions(getMatchPassMapBySourcePrisma, [
        { matchId, source: 'AI' },
      ]),
    ],
  }) as [{ data: TeamPassNetworkData[] }, { data: TeamPassNetworkData[] }];

  const models = Array.from(new Set(sources.ai_runs.map((r) => r.model)));
  const reviewed =
    sources.ai_runs.length > 0 && sources.ai_runs.every((r) => r.is_reviewed);
  const manualSorted = sortHomeFirst(manual, homeTeamId);
  const aiSorted = sortHomeFirst(ai, homeTeamId);
  const teams = manualSorted.length >= aiSorted.length ? manualSorted : aiSorted;
  const aiBadge = `AI 기록 · ${models.join(', ') || '모델 미상'}`;

  return (
    <div className="mt-4 space-y-3">
      <SectionHeader>
        <div
          role="tablist"
          aria-label="기록 출처"
          className="inline-flex rounded-md bg-gray-100 p-0.5"
        >
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="tab"
              aria-selected={mode === m.value}
              onClick={() => setMode(m.value)}
              className={`min-h-[32px] rounded px-2.5 text-xs font-medium transition-colors ${
                mode === m.value
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </SectionHeader>

      <p className="text-xs leading-relaxed text-gray-500">
        이 경기는 운영자 직접 기록(
        {sources.manual_count.toLocaleString('ko-KR')}건)과 AI 기록(
        {sources.ai_count.toLocaleString('ko-KR')}건)이 따로 있습니다. AI 기록은{' '}
        {models.join(', ') || 'AI'}가 경기 영상을 보고 기록했습니다(
        {reviewed ? '운영자 검수 완료' : '운영자 검수 전'}). 통계·평점은 직접
        기록 기준입니다.
      </p>

      {mode === 'both' ? (
        <>
          <CompareTable sources={sources} teams={teams} />
          {teams.map((team) => {
            const m = manual.find((t) => t.team_id === team.team_id);
            const a = ai.find((t) => t.team_id === team.team_id);
            return (
              <div
                key={team.team_id}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {m ? (
                  <TeamPassMapCard
                    teamData={m}
                    homeTeamId={homeTeamId}
                    badge={SOURCE_LABEL.MANUAL}
                  />
                ) : (
                  <div />
                )}
                {a ? (
                  <TeamPassMapCard
                    teamData={a}
                    homeTeamId={homeTeamId}
                    badge={aiBadge}
                  />
                ) : (
                  <div />
                )}
              </div>
            );
          })}
        </>
      ) : (
        <TeamPassMapGrid
          data={mode === 'MANUAL' ? manual : ai}
          homeTeamId={homeTeamId}
        />
      )}
    </div>
  );
}

function PassMapSectionInner({
  matchId,
  homeTeamId,
}: {
  matchId: number;
  homeTeamId: number;
}) {
  const { data: sources } = useGoalSuspenseQuery(getMatchActionSourcesPrisma, [
    matchId,
  ]) as { data: MatchActionSources };

  if (sources.manual_count > 0 && sources.ai_count > 0) {
    return (
      <BothSourcesPassMap
        matchId={matchId}
        homeTeamId={homeTeamId}
        sources={sources}
      />
    );
  }
  if (sources.manual_count === 0 && sources.ai_count === 0) return null;
  return <SingleSourcePassMap matchId={matchId} homeTeamId={homeTeamId} />;
}

export default function PassMapSection({
  matchId,
  homeTeamId,
}: {
  matchId: number;
  homeTeamId: number;
}) {
  return (
    <GoalWrapper fallback={null}>
      <PassMapSectionInner matchId={matchId} homeTeamId={homeTeamId} />
    </GoalWrapper>
  );
}
