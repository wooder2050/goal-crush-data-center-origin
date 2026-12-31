'use client';

import Image from 'next/image';

import type { ActionSourceType } from '@/features/matches/api-prisma';
import { useGoalQuery } from '@/hooks/useGoalQuery';
import { shortenSeasonName } from '@/lib/utils';

import PlayerRecordTabs, {
  RecordTabMessage,
  usePlayerRecordSource,
} from './PlayerRecordTabs';

interface CurrentSeasonData {
  season_id: number;
  season_name: string;
  team: { team_id: number; team_name: string; logo: string | null } | null;
  is_goalkeeper: boolean;
  matches: number;
  /** 직접 기록 탭에만 */
  starters?: number;
  /** AI 기록 탭에만 */
  key_passes?: number;
  saves?: number;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  clean_sheets: number;
  goals_conceded: number;
  /** 직접 기록 탭에만(승부차기) */
  pk_saves?: number;
  avg_rating: number | null;
  avg_xt_rating: number | null;
}

async function fetchCurrentSeason(
  playerId: number,
  source: ActionSourceType
): Promise<{ data: CurrentSeasonData | null }> {
  const res = await fetch(
    `/api/stats/player-current-season?player_id=${playerId}${source === 'AI' ? '&source=AI' : ''}`
  );
  if (!res.ok) throw new Error('Failed to fetch current season');
  return res.json();
}

fetchCurrentSeason.queryKey = 'player-current-season';

function RatingBadge({ value }: { value: number | null }) {
  if (!value) return <p className="text-[16px] font-medium text-gray-400">-</p>;
  const bg =
    value >= 9.0
      ? 'bg-[#14A0FF]'
      : value >= 7.0
        ? 'bg-[#33C771]'
        : 'bg-[#FF963F]';
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[14px] font-bold text-white ${bg}`}
    >
      {value.toFixed(2)}
    </span>
  );
}

export default function CurrentSeasonCard({ playerId }: { playerId: number }) {
  // 직접 기록 응답은 카드 머리말(시즌·팀)과 AI 탭을 보일지 판단에도 쓴다
  const { data: manual } = useGoalQuery(
    fetchCurrentSeason,
    [playerId, 'MANUAL'],
    { staleTime: 5 * 60 * 1000 }
  );
  const seasonId = manual?.data?.season_id;
  const record = usePlayerRecordSource(playerId, (s) => ({
    ai: seasonId != null && s.ai_season_ids.includes(seasonId),
    manual: true,
  }));
  const isAi = record.source === 'AI';
  const { data: ai, isLoading: isAiLoading } = useGoalQuery(
    fetchCurrentSeason,
    [playerId, 'AI'],
    { staleTime: 5 * 60 * 1000, enabled: isAi }
  );

  const stats = manual?.data;
  const shown = isAi ? ai?.data : stats;

  if (!stats) return null;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#F0F0F0] bg-white">
      {/* Header */}
      <div className="border-b border-gray-100 px-6 py-4">
        <div className="flex items-center gap-2">
          {stats.team?.logo && (
            <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded-full">
              <Image
                src={stats.team.logo}
                alt="팀"
                fill
                sizes="20px"
                className="object-cover"
              />
            </span>
          )}
          <span className="text-[16px] font-medium text-gray-900">
            {shortenSeasonName(stats.season_name)}
          </span>
        </div>
      </div>

      {/* Stats grid */}
      <PlayerRecordTabs
        record={record}
        manualNote="공식 경기 기록과, 운영자가 기록한 플레이로 계산한 평점입니다."
        aiNote="이 시즌에서 AI 기록이 있는 경기만 모았습니다."
      />
      {!shown ? (
        <RecordTabMessage isLoading={isAiLoading} />
      ) : shown.is_goalkeeper ? (
        <GoalkeeperStats stats={shown} isAi={isAi} />
      ) : (
        <FieldPlayerStats stats={shown} isAi={isAi} />
      )}
    </div>
  );
}

function FieldPlayerStats({
  stats,
  isAi,
}: {
  stats: CurrentSeasonData;
  isAi: boolean;
}) {
  return (
    <>
      <div className="grid grid-cols-4 divide-x divide-gray-100 border-b border-gray-100">
        <StatCell label="득점" value={stats.goals} />
        <StatCell label="어시스트" value={stats.assists} />
        {isAi ? (
          <StatCell label="키 패스" value={stats.key_passes ?? 0} />
        ) : (
          <StatCell label="선발" value={stats.starters ?? 0} />
        )}
        <StatCell label="경기" value={stats.matches} />
      </div>
      <div className="grid grid-cols-4 divide-x divide-gray-100">
        <div className="py-5 text-center">
          <RatingBadge value={stats.avg_rating} />
          <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">평점</p>
        </div>
        <div className="py-5 text-center">
          <RatingBadge value={stats.avg_xt_rating} />
          <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">xT 평점</p>
        </div>
        <CardCell
          label="경고"
          count={stats.yellow_cards}
          color="bg-yellow-400"
        />
        <CardCell label="퇴장" count={stats.red_cards} color="bg-red-500" />
      </div>
    </>
  );
}

function GoalkeeperStats({
  stats,
  isAi,
}: {
  stats: CurrentSeasonData;
  isAi: boolean;
}) {
  return (
    <>
      <div className="grid grid-cols-4 divide-x divide-gray-100 border-b border-gray-100">
        <StatCell label="클린 시트" value={stats.clean_sheets} />
        <StatCell label="실점 수" value={stats.goals_conceded} />
        {isAi ? (
          <StatCell label="선방" value={stats.saves ?? 0} />
        ) : (
          <StatCell label="PK 선방" value={stats.pk_saves ?? 0} />
        )}
        <div className="py-5 text-center">
          <RatingBadge value={stats.avg_rating} />
          <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">평점</p>
        </div>
      </div>
      <div className="grid grid-cols-4 divide-x divide-gray-100">
        <StatCell label="경기" value={stats.matches} />
        <div className="py-5 text-center">
          <RatingBadge value={stats.avg_xt_rating} />
          <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">xT 평점</p>
        </div>
        <CardCell
          label="경고"
          count={stats.yellow_cards}
          color="bg-yellow-400"
        />
        <CardCell label="퇴장" count={stats.red_cards} color="bg-red-500" />
      </div>
    </>
  );
}

function StatCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="py-5 text-center">
      <p className="text-[16px] font-medium text-gray-900">{value}</p>
      <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">{label}</p>
    </div>
  );
}

function CardCell({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  return (
    <div className="py-5 text-center">
      <p className="flex items-center justify-center gap-1 text-[16px] font-medium text-gray-900">
        <span
          className={`inline-block h-3 w-2.5 rounded-sm ${color}`}
          aria-hidden="true"
        />
        {count}
      </p>
      <p className="mt-1 text-[14px] font-medium text-[#9F9F9F]">{label}</p>
    </div>
  );
}
