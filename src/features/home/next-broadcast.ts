import { formatKstLongDate, kstDayDiff } from '@/lib/kst';

/**
 * 휴식기에 보여 줄 다음 방송. SBS 발표로 확인한 것만 넣는다.
 * 방송 시작 시각이 지나면 안내가 저절로 사라진다.
 * 출처: SBS 보도자료(2026-12-10 배포), 조이뉴스24 2026-12-18
 */
const NEXT_BROADCAST = {
  startsAt: '2027-01-13T21:00:00+09:00',
  dayTime: '(수) 밤 9시',
  news: '새 리그로 시작하고, 새 팀 FC히트트롯이 합류합니다.',
};

export interface BroadcastNotice {
  heading: string;
  when: string;
  dday: number;
  news: string;
}

export function getBroadcastNotice(now = new Date()): BroadcastNotice | null {
  const { startsAt, dayTime, news } = NEXT_BROADCAST;
  if (now.getTime() >= new Date(startsAt).getTime()) return null;
  const dday = kstDayDiff(startsAt, now);
  return {
    heading:
      dday === 0
        ? '오늘 골때녀 방송합니다'
        : '골때녀는 휴식기라 오늘 방송이 없습니다',
    when: `${formatKstLongDate(startsAt)}${dayTime}`,
    dday,
    news,
  };
}
