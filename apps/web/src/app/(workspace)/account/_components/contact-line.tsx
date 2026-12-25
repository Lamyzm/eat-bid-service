/**
 * @module 책임: 운영 설정의 문의 전화(휴대폰에서는 누르면 전화)와 상담 시간을 칸 아래 한 줄로 그린다. 번호가 비어 있으면 줄을 그리지 않는다(ADR 0089 결정 7).
 * 이용권 칸과 도움말 칸이 함께 쓴다.
 */
'use client';

import { businessInfo } from '@/shell/site/business-info';

import { useOperatorContact } from '../_hooks/use-account-reads';
import { valueOrNull } from '../_utils/read-state';

export function ContactLine() {
  const phone = valueOrNull(useOperatorContact())?.contact.phoneNumber ?? null;
  if (phone === null) return null;
  return (
    <div className='flex flex-wrap items-baseline justify-between gap-x-3 rounded-control bg-tile-ink/7 px-4 py-2.5 text-label font-semibold'>
      <p>
        문의 전화{' '}
        <a
          href={`tel:${phone}`}
          className='relative z-2 rounded-focus after:absolute after:-inset-x-2 after:-inset-y-3.5 font-bold tabular-nums underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tile-ink focus-visible:outline-solid'
        >
          {phone}
        </a>
      </p>
      {businessInfo.supportHours === null ? null : (
        <p className='tabular-nums'>{businessInfo.supportHours}</p>
      )}
    </div>
  );
}
