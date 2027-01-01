/**
 * @module 책임: 업체 머리의 상호 옆에, 전화하지 않을 업체로 표시했을 때만 표지를 단다. 운영 판 캐시를 읽어 판에서 바꾸면 머리도 바로 바뀐다(#712).
 */
'use client';

import type { OperatorFirmV1Response } from '@/api/operator';
import { ToneTag } from '@/shared/ui/tone-tag';

import { useFirm } from '../hooks/use-firm';
import { declineStanding } from '../utils/present-firm';

export function DeclineTag({ initial }: { readonly initial: OperatorFirmV1Response }) {
  const firm = useFirm(initial);
  return declineStanding(firm.decline.changes).kind === 'on' ? (
    <ToneTag tone='neutral'>전화하지 않을 업체</ToneTag>
  ) : null;
}
