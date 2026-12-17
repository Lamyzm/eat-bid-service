/**
 * @module 책임: 업체 머리 상호 옆에 `영업 안 함`이 켜져 있을 때만 표지를 단다. 운영 판 캐시를 읽어 판에서 켜고 끄면 머리도 바로 바뀐다(#712).
 */
'use client';

import type { OperatorFirmV1Response } from '@/api/operator';
import { ToneTag } from '@/shared/ui/tone-tag';

import { useFirm } from '../hooks/use-firm';
import { declineStanding } from '../utils/present-firm';

export function DeclineTag({ initial }: { readonly initial: OperatorFirmV1Response }) {
  const firm = useFirm(initial);
  return declineStanding(firm.decline.changes).kind === 'on' ? (
    <ToneTag tone='neutral'>영업 안 함</ToneTag>
  ) : null;
}
