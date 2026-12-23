import type { BroadcastNotice } from '../next-broadcast';

/** 휴식기 안내 — '오늘 방송'을 찾아온 사람이 첫 줄에서 답을 얻게 한다. */
export default function NextBroadcastNotice({
  notice,
}: {
  notice: BroadcastNotice;
}) {
  return (
    <section
      aria-label="다음 방송 안내"
      className="mb-4 rounded-xl border border-gray-200 bg-white p-4"
    >
      <h2 className="text-sm font-medium text-gray-600">{notice.heading}</h2>
      <p className="mt-1 text-lg font-bold text-gray-900">
        다음 방송 {notice.when}
        <span className="ml-2 whitespace-nowrap text-sm font-semibold text-emerald-700">
          {notice.dday === 0 ? 'D-day' : `D-${notice.dday}`}
        </span>
      </p>
      <p className="mt-1 text-sm text-gray-600">{notice.news}</p>
    </section>
  );
}
