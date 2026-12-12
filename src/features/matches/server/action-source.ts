import { prisma } from '@/lib/prisma';

/**
 * 한 경기에 운영자 직접 기록(MANUAL)과 AI 기록(AI)이 함께 있을 수 있다.
 * 통계·평점·패스 네트워크 기본값은 "대표 기록" 하나만 쓴다 — 두 기록을 합쳐 세면 수가 두 배가 된다.
 * 대표 기록: 직접 기록이 있으면 직접 기록, 없으면 AI 기록.
 */
export type ActionSourceValue = 'MANUAL' | 'AI';

export function parseActionSource(
  value: string | null | undefined
): ActionSourceValue | null {
  return value === 'MANUAL' || value === 'AI' ? value : null;
}

/** 경기의 대표 기록 출처. 액션이 없으면 null */
export async function getPrimaryActionSource(
  matchId: number
): Promise<ActionSourceValue | null> {
  const manual = await prisma.matchAction.findFirst({
    where: { match_id: matchId, source: 'MANUAL' },
    select: { action_id: true },
  });
  if (manual) return 'MANUAL';
  const ai = await prisma.matchAction.findFirst({
    where: { match_id: matchId, source: 'AI' },
    select: { action_id: true },
  });
  return ai ? 'AI' : null;
}

/** 여러 경기 액션 중 대표 기록만 남긴다(직접 기록이 있는 경기의 AI 기록 제외) */
export function keepPrimarySource<
  T extends { match_id: number; source: ActionSourceValue },
>(actions: T[]): T[] {
  const manualMatches = new Set(
    actions.filter((a) => a.source === 'MANUAL').map((a) => a.match_id)
  );
  return actions.filter(
    (a) => a.source === 'MANUAL' || !manualMatches.has(a.match_id)
  );
}

/**
 * SQL 조건: 대표 기록만. alias는 match_actions 테이블 별칭.
 * 직접 기록이 있는 경기면 MANUAL만, 없으면 AI도 포함.
 */
export function primarySourceSql(alias: string): string {
  return `(${alias}.source = 'MANUAL' OR NOT EXISTS (SELECT 1 FROM match_actions mx_src WHERE mx_src.match_id = ${alias}.match_id AND mx_src.source = 'MANUAL'))`;
}
