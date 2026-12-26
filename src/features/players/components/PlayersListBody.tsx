'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Fragment } from 'react';

import { AdSlot } from '@/components/AdSlot';
import { Card, CardContent, CardTitle } from '@/components/ui';
import { getPositionColor } from '@/features/matches/lib/matchUtils';
import type { PlayersPageItem } from '@/features/players/api-prisma';
import SkeletonCard from '@/features/players/components/SkeletonCard';
import SeasonListBadges from '@/features/teams/components/SeasonListBadges';

/**
 * 광고 앞에 놓는 선수 카드 수. 모바일(1열)은 카드가 커서 뒤로 미루면 아무도 못 본다.
 * 3열 화면에서 생기는 빈칸은 grid-flow-row-dense가 뒤 카드로 채운다
 */
const AD_AFTER_CARDS = 4;

export default function PlayersListBody({
  items,
  showFillers,
  showAd = false,
}: {
  items: PlayersPageItem[];
  showFillers: boolean;
  showAd?: boolean;
}) {
  // responsive fillers to keep the grid edges clean
  const fill2 = (2 - (items.length % 2)) % 2; // mobile (2 cols)
  const fill3 = (3 - (items.length % 3)) % 3; // md (3 cols)
  const fill4 = (4 - (items.length % 4)) % 4; // lg (4 cols)

  return (
    <div className="space-y-4">
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {items.length === 0 ? (
          <div className="col-span-1 sm:col-span-2 md:col-span-3 lg:col-span-4 text-center text-sm text-gray-500 py-8">
            검색 결과가 없습니다.
          </div>
        ) : (
          items.map((p, i) => {
            const hasImage = Boolean(p.profile_image_url);
            const seasonLabels = (p.seasons ?? [])
              .map((s) => s.season_name || (s.year ? `시즌 ${s.year}` : null))
              .filter((x): x is string => Boolean(x));
            const totals = p.totals;
            return (
              <Fragment key={p.player_id}>
                <Card className="group overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:ring-1 hover:ring-gray-200">
                  <Link href={`/players/${p.player_id}`}>
                    <div className="relative w-full aspect-[3/4] bg-white flex items-center justify-center">
                      {hasImage ? (
                        <Image
                          src={p.profile_image_url || ''}
                          alt={`${p.name} 프로필 이미지`}
                          fill
                          sizes="(max-width: 640px) 100vw, 25vw"
                          className="object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-gray-100 to-gray-200 flex flex-col items-center justify-center gap-2">
                          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/80 text-2xl font-bold text-gray-400">
                            {p.name.charAt(0)}
                          </div>
                          <span className="text-sm font-medium text-gray-400">
                            {p.name}
                          </span>
                        </div>
                      )}
                    </div>
                    <CardContent className="p-3">
                      <div className="text-xs text-gray-600 flex items-center gap-4">
                        <span className="inline-flex items-center gap-1">
                          {p.team?.team_id && p.team?.logo ? (
                            <span className="relative inline-block h-5 w-5 overflow-hidden rounded-full align-middle">
                              <Image
                                src={p.team.logo}
                                alt={`${p.team.team_name} 로고`}
                                fill
                                sizes="20px"
                                className="object-cover"
                              />
                            </span>
                          ) : (
                            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-gray-200 text-[10px] text-gray-700">
                              {(p.team?.team_name ?? '팀').charAt(0)}
                            </span>
                          )}
                          <span>{p.team?.team_name ?? '팀 미정'}</span>
                        </span>
                        <span className="text-gray-300">|</span>
                        {p.position ? (
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${getPositionColor(
                              p.position
                            )}`}
                          >
                            {p.position}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            -
                          </span>
                        )}
                      </div>
                      <CardTitle className="mt-1 text-base font-semibold text-gray-900">
                        {p.jersey_number != null ? (
                          <span className="mr-1 text-gray-500">
                            #{p.jersey_number}
                          </span>
                        ) : null}
                        {p.name}
                      </CardTitle>
                      {totals && (
                        <div className="mt-1 text-xs text-gray-600 space-y-0.5">
                          <div>🗓️ 출전 {totals.appearances ?? 0}</div>
                          <div>
                            ⚽️ 골 {totals.goals ?? 0} · 🤝 도움{' '}
                            {totals.assists ?? 0}
                            {(totals.goals_conceded ?? 0) > 0 && (
                              <> · 🥅 실점 {totals.goals_conceded}</>
                            )}
                          </div>
                        </div>
                      )}
                      {seasonLabels.length > 0 && (
                        <div className="mt-2">
                          <SeasonListBadges
                            labels={seasonLabels}
                            max={3}
                            align="start"
                          />
                        </div>
                      )}
                    </CardContent>
                  </Link>
                </Card>
                {showAd && i === AD_AFTER_CARDS - 1 && (
                  <AdSlot placement="playerList" className="col-span-full" />
                )}
              </Fragment>
            );
          })
        )}

        {showFillers &&
          fill2 > 0 &&
          Array.from({ length: fill2 }).map((_, i) => (
            <SkeletonCard key={`fill-2-${i}`} className="md:hidden" />
          ))}
        {showFillers &&
          fill3 > 0 &&
          Array.from({ length: fill3 }).map((_, i) => (
            <SkeletonCard
              key={`fill-3-${i}`}
              className="hidden md:block lg:hidden"
            />
          ))}
        {showFillers &&
          fill4 > 0 &&
          Array.from({ length: fill4 }).map((_, i) => (
            <SkeletonCard key={`fill-4-${i}`} className="hidden lg:block" />
          ))}
      </div>
    </div>
  );
}
