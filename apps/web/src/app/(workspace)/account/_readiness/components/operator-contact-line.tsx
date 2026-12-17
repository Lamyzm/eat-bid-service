/**
 * @module 책임: 운영 설정의 문의 번호(휴대폰에서는 누르면 전화)와 상담 시간을 `문의` 한 줄로 그린다. 번호가 비어 있으면 줄을 그리지 않는다(ADR
 * 0089 결정 7 사용자 결정 D). 준비 순서 이용권 줄과 넓은 화면의 이용권 판이 같은 줄을 쓴다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { cn } from '@/shared/lib/cn';
import { businessInfo } from '@/shell/site/business-info';

export function OperatorContactLine({
  scope,
  className,
  variant = 'line'
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly className?: string;
  /** `item`은 이용권 판의 라벨·값 목록(`dl`) 한 줄로 그린다. */
  readonly variant?: 'line' | 'item';
}) {
  const contact = useQuery(accountQueries.operatorContact(scope));
  const phone = contact.data?.contact.phoneNumber ?? null;
  if (phone === null) return null;
  if (variant === 'item') {
    return (
      <div className='grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-3'>
        <dt className='text-label text-ink-3'>문의</dt>
        <dd className='text-label'>
          <a href={`tel:${phone}`} className='font-semibold text-brand-strong tabular-nums'>
            {phone}
          </a>
          {businessInfo.supportHours === null ? null : (
            <span className='text-ink-3'> {businessInfo.supportHours}</span>
          )}
        </dd>
      </div>
    );
  }
  return (
    <span className={cn(className)}>
      <span className='text-ink-3'>문의</span>{' '}
      <a href={`tel:${phone}`} className='font-semibold text-brand-strong tabular-nums'>
        {phone}
      </a>
      {businessInfo.supportHours === null ? null : (
        <span className='text-ink-3'> {businessInfo.supportHours}</span>
      )}
    </span>
  );
}
