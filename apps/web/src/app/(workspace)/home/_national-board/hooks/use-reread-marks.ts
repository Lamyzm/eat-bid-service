/**
 * @module 책임: 지도·타일의 건수와 목록이 같은 수집 build에서 나왔는지 견준다. 두 읽기 사이에 새 build가 들어와 어긋나면 표지를 바로 다시 읽는다. 표지가 새
 * build를 알리면 뒤처진 쪽이 스스로 다시 읽는다(`useRereadWhenBehind`).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { intakeQueryKeys } from '@/api/intake';

import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { buildsApart, isAhead, type BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';

/** `list`는 목록을 아직 받지 못했거나 앞 조건의 목록을 보이는 중이면 null이다. */
export function useRereadMarksWhenApart(counts: BuiltRead, list: BuiltRead | null): void {
  const client = useQueryClient();
  const marks = useIntakeMarks();
  // 표지가 새 build를 이미 알렸으면 뒤처진 쪽이 다시 읽는 중이라 기다린다.
  const marksAreOld = list !== null && (isAhead(counts, marks) || isAhead(list, marks));
  const apart = marksAreOld ? buildsApart(counts, list) : null;
  // 표지가 여전히 앞 build를 답해도 같은 어긋남으로는 한 번만 읽는다. 그 뒤는 30초마다의 읽기에 맡긴다.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (apart === null || apart === asked.current) return;
    asked.current = apart;
    void client.refetchQueries({ queryKey: intakeQueryKeys.marks() });
  }, [apart, client]);
}
