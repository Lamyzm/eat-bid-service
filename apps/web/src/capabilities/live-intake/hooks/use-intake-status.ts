/**
 * @module 책임: 수집 표지를 보일 때만 30초마다 읽어 화면이 그릴 상태 하나(`{ kind }`)로 돌려준다(ADR 0121, web redesign 02 §2.2).
 *
 * 실패를 화면에서 `isError`로 가르지 않게 여기서 값으로 바꾼다(apps/web AGENTS 화면 상태). 표지를 못 읽은 것은 목록을 막을 일이
 * 아니라 `마지막 수집 –` 한 칸이므로 `unknown`이다. 앞서 읽은 표지가 있으면 그 값을 버리지 않는다 — 한 번 실패로 머리 글이 지워지면
 * 30초마다 흔들린다.
 */
import { useQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeStatusV1Response } from '@/api/intake';

export type IntakeStatusRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'ready'; readonly status: IntakeStatusV1Response };

export function useIntakeStatus(): IntakeStatusRead {
  const query = useQuery(intakeQueries.status());
  if (query.data !== undefined) return { kind: 'ready', status: query.data };
  if (query.isError) return { kind: 'unknown' };
  return { kind: 'pending' };
}
