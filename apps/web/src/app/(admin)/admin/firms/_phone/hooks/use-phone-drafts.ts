/**
 * @module 책임: 어느 번호 칸에 저장하지 않은 글이 있는지와, 그 칸을 언제 본 것인지를 든다. 적는 사이 다른 담당자가 그 칸을 바꿔도 적던 글이 남고, 남은 글이 있는 동안 번호 칸이 다른
 * 것으로 바뀌지 않는다(#1685).
 */
'use client';

import { useState } from 'react';

import type { OperatorFirmPhoneSourceKind } from '@/api/operator';

export interface PhoneDraft {
  /** 적기 시작할 때 보이던 칸이 바뀐 시각이다. 지금 칸과 다르면 적는 사이 다른 담당자가 바꿨다. */
  readonly from: string | null;
  /** 저장할 때 보낼 시각이다. 서버가 저장하지 않았으면 그때 새로 보인 칸의 시각으로 바뀐다. */
  readonly seenUpdatedAt: string | null;
}

export interface PhoneDrafts {
  readonly any: boolean;
  readonly of: (kind: OperatorFirmPhoneSourceKind) => PhoneDraft | null;
  /** 이미 적는 중이면 그대로 둔다. */
  readonly start: (kind: OperatorFirmPhoneSourceKind, updatedAt: string | null) => void;
  /** 적는 중인 칸을 새로 보았다. 적는 중이 아니면 아무 일도 없다. */
  readonly look: (kind: OperatorFirmPhoneSourceKind, updatedAt: string | null) => void;
  readonly stop: (kind: OperatorFirmPhoneSourceKind) => void;
}

const NONE: ReadonlyMap<OperatorFirmPhoneSourceKind, PhoneDraft> = new Map();

export function usePhoneDrafts(): PhoneDrafts {
  const [drafts, setDrafts] = useState(NONE);
  return {
    any: drafts.size > 0,
    of: (kind) => drafts.get(kind) ?? null,
    start: (kind, updatedAt) =>
      setDrafts((now) =>
        now.has(kind) ? now : new Map(now).set(kind, { from: updatedAt, seenUpdatedAt: updatedAt })
      ),
    look: (kind, updatedAt) =>
      setDrafts((now) => {
        const draft = now.get(kind);
        return draft === undefined
          ? now
          : new Map(now).set(kind, { ...draft, seenUpdatedAt: updatedAt });
      }),
    stop: (kind) =>
      setDrafts((now) =>
        now.has(kind) ? new Map([...now].filter(([writing]) => writing !== kind)) : now
      )
  };
}
