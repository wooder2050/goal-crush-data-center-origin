/**
 * 한 경기에 운영자 직접 기록(MANUAL)과 AI 기록(AI)이 함께 있을 수 있고, 둘은 따로 모은다(2026-12-31 결정).
 * 통계·평점·패스 네트워크·타임라인의 기본값은 직접 기록만 쓴다.
 * 직접 기록이 없는 경기라도 AI 기록으로 대신하지 않는다 — AI 기록은 source=AI로 요청한 화면에서만 보인다.
 */
export type ActionSourceValue = 'MANUAL' | 'AI';

export const DEFAULT_ACTION_SOURCE: ActionSourceValue = 'MANUAL';

export function parseActionSource(
  value: string | null | undefined
): ActionSourceValue | null {
  return value === 'MANUAL' || value === 'AI' ? value : null;
}
