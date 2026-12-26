import { useEffect, useState } from 'react';

/**
 * 조건이 한 번 참이 되면 계속 참으로 유지한다.
 * 필터·선택을 바꿔 데이터를 다시 불러오는 동안 광고 칸이 언마운트됐다가
 * 다시 요청되는 것을 막는 용도.
 */
export function useLatch(condition: boolean): boolean {
  const [latched, setLatched] = useState(condition);
  useEffect(() => {
    if (condition) setLatched(true);
  }, [condition]);
  return latched || condition;
}
