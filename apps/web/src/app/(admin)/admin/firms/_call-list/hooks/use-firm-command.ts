/**
 * @module 책임: 업체마다 명령을 따로 보낸다. 같은 업체에 보낸 명령이 끝나기 전에 온 누름만 버려, 여러 곳을 이어서 담거나 뺄 수 있다(#1689).
 */
'use client';

import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useRef, useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

export interface FirmCommand<Data, Variables> {
  /** 보내는 중인 업체들이다. */
  readonly sending: ReadonlySet<string>;
  /** `onSuccess`가 기다린 일까지 끝난 뒤에 답을 돌려준다. 버렸거나 실패했으면 null이다. 실패는 `onError`가 알린다. */
  readonly send: (variables: Variables) => Promise<Data | null>;
}

export function useFirmCommand<Data, Variables extends { readonly supplierPartyId: string }>(
  options: UseMutationOptions<Data, Error, Variables>
): FirmCommand<Data, Variables> {
  const { mutateAsync } = useMutation(options);
  const busy = useRef(new Set<string>());
  const [sending, setSending] = useState(NONE);
  const send = async (variables: Variables) => {
    const { supplierPartyId: id } = variables;
    if (busy.current.has(id)) return null;
    busy.current.add(id);
    setSending(new Set(busy.current));
    try {
      return await mutateAsync(variables);
    } catch {
      return null;
    } finally {
      busy.current.delete(id);
      // 뒤에 보낸 명령이 목록을 다시 읽는 동안에는 앞 업체도 옛 목록 위에 있다. 모두 끝난 뒤에 함께 푼다.
      if (busy.current.size === 0) setSending(NONE);
    }
  };
  return { sending, send };
}
