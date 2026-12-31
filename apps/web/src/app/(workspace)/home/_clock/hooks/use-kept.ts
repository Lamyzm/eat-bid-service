/**
 * @module 책임: 새 답 한 벌이 다 모일 때까지 앞의 한 벌을 그대로 준다. 목록과 값 상태는 서로 다른 조회라, 하나만 온 동안 그리면 칸이 뼈대로 돌아가거나 앞 사업장의 공고에 새
 * 사업장의 수가 붙는다.
 */
'use client';

import { useState } from 'react';

/**
 * @param next 다 모인 한 벌이다. 덜 모였으면 null이다. 같은 답이면 같은 객체여야 한다.
 * @param takesOver 새 벌이 앞 벌을 대신해도 되는가다. 보이는 벌이 아직 없으면 묻지 않는다.
 */
export function useKept<Value extends object>(
  next: Value | null,
  takesOver: (next: Value, kept: Value) => boolean
): Value | null {
  const [kept, setKept] = useState(next);
  const shown = next !== null && (kept === null || takesOver(next, kept)) ? next : kept;
  if (shown !== kept) setKept(shown);
  return shown;
}
