'use client';

import type { ActionSourceType, MatchActionSources } from '../../api-prisma';

/** 경기 상세 탭들(통계·평점)이 함께 쓰는 기록 출처 상태 */
export interface RecordSourceState {
  /** AI 기록이 없는 경기면 undefined — 전환을 보이지 않고 원래 화면 그대로 */
  source?: ActionSourceType;
  sources?: MatchActionSources;
  onSourceChange: (v: ActionSourceType) => void;
}

const SOURCE_TABS: { value: ActionSourceType; label: string }[] = [
  { value: 'MANUAL', label: '직접 기록' },
  { value: 'AI', label: 'AI 기록' },
];

/** 직접 기록과 AI 기록 중 무엇으로 볼지 — AI 기록이 있는 경기에만 */
export default function RecordSourceSwitch({
  source,
  sources,
  onSourceChange,
  aiNote,
  manualNote = '운영자가 방송 화면을 보고 직접 기록한 값입니다.',
}: Omit<RecordSourceState, 'sources'> & {
  sources?: {
    manual_count: number;
    ai_runs: { model: string; is_reviewed: boolean }[];
  };
  /** AI 기록을 골랐을 때 안내 뒤에 덧붙일 문장 */
  aiNote?: string;
  manualNote?: string;
}) {
  if (!source || !sources) return null;
  const hasManual = sources.manual_count > 0;
  const models = Array.from(new Set(sources.ai_runs.map((r) => r.model)));
  const reviewed =
    sources.ai_runs.length > 0 && sources.ai_runs.every((r) => r.is_reviewed);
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
            aria-selected={source === t.value}
            onClick={() => onSourceChange(t.value)}
            className={`min-h-[36px] rounded px-3 text-sm font-medium transition-colors ${
              source === t.value
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="break-keep text-xs leading-relaxed text-gray-500">
        {source === 'AI'
          ? `AI(${models.join(', ') || '모델 미상'})가 경기 영상을 보고 기록한 플레이로 계산했습니다(${reviewed ? '운영자 검수 완료' : '운영자 검수 전'}).${aiNote ? ` ${aiNote}` : ''}`
          : manualNote}
      </p>
    </div>
  );
}
