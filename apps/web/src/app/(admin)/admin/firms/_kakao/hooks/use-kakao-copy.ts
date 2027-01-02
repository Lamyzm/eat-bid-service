/** @module 책임: 투찰 기록을 골랐으면 링크를 오늘부터 다시 열어 두고, 그 주소가 든 글을 한 번에 복사한다(#1737). */
'use client';

import { operatorQueries } from '@/api/operator';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import { useLateCopy } from './use-late-copy';
import { usePutRecordLink } from './use-record-link';

interface CopyInput {
  /** 글에 투찰 기록이 들어간다. */
  readonly withRecord: boolean;
  /** 투찰 기록이 들어가면 그 링크의 값을 받는다. 들어가지 않으면 null이다. */
  readonly compose: (recordToken: string | null) => string;
}

export interface KakaoCopy {
  readonly copying: boolean;
  /** 방금 복사한 글이다. 고른 것을 바꾸면 보낼 글과 달라진다. */
  readonly copied: string | null;
  readonly copy: (input: CopyInput) => void;
}

export function useKakaoCopy(supplierPartyId: string): KakaoCopy {
  const putLink = usePutRecordLink(supplierPartyId);
  const issue = useSingleMutation({
    ...operatorQueries.issueFirmRecordLink(supplierPartyId),
    onSuccess: (issued) =>
      putLink(
        issued.kind === 'issued'
          ? { hasRecord: true, link: issued.link }
          : { hasRecord: false, link: null }
      )
  });
  const { progress, copy } = useLateCopy();
  const issueToken = () =>
    new Promise<string>((resolve, reject) => {
      issue.mutate(undefined, {
        onSuccess: (issued) => {
          if (issued.kind === 'issued') resolve(issued.link.token);
          else reject(new Error('보낼 투찰 기록이 없습니다'));
        },
        onError: reject
      });
    });
  return {
    copying: progress.kind === 'copying',
    copied: progress.kind === 'copied' ? progress.text : null,
    copy: ({ withRecord, compose }) =>
      void copy(async () => compose(withRecord ? await issueToken() : null))
  };
}
