/**
 * @module 책임: 사업장 하나의 자세한 것을 그린다 — 등록일, 같은 번호를 등록한 고객, 넣을 지역, 함께 넣은 고객, 그 업체의 값과 성적으로 가는 길,
 * 사업장 빼기(admin-area §6). 고른 사업장 판과 새 고객 표의 펼친 줄이 함께 쓰며, 자리가 넓으면 함께 넣은 고객을 오른쪽에 나란히 둔다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { businessNumberText, dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import { buildCustomerRoute, buildFirmBrowseRoute, buildFirmReviewRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';

import { BusinessAreaLine } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/components/business-area-line';
import { SharedCustomers } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/components/shared-customers';
import { RevokeBusiness } from './revoke-business';

interface BusinessDetailProps {
  readonly workspaceId: string;
  readonly business: OperatorCustomerBusiness;
  /** 사업장을 빼면 이 자리가 사라진다. 초점을 보낼 사업장 제목이다. */
  readonly headingId: string;
  readonly today: Temporal.PlainDate;
  /** 등록일 위에 더할 줄(`DetailRow`)이다. 표의 펼친 줄은 표에 이미 있는 값을 되풀이하지 않는다. */
  readonly children?: ReactNode;
}

export function DetailRow({
  label,
  children
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <>
      <dt>{label}</dt>
      <dd className='flex flex-wrap justify-end gap-x-2 font-bold text-ink-1 tabular-nums'>
        {children}
      </dd>
    </>
  );
}

export function BusinessDetail({
  workspaceId,
  business,
  headingId,
  today,
  children
}: BusinessDetailProps) {
  const { registeredBusinessId, sameNumberWorkspaceIds } = business;
  const name = business.label ?? businessNumberText(business.businessNumber);
  return (
    <div className='@container text-body'>
      <div className='grid gap-4 @min-[34rem]:grid-cols-2 @min-[34rem]:gap-x-8'>
        <div className='grid content-start gap-4'>
          <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-ink-2'>
            {children}
            <DetailRow label='등록일'>
              {dateText(kstDateOfText(business.registeredAt), today)}
            </DetailRow>
            {sameNumberWorkspaceIds.length === 0 ? null : (
              <DetailRow label='같은 사업자번호'>
                {sameNumberWorkspaceIds.map((other) => (
                  <Link
                    key={other}
                    href={buildCustomerRoute(other)}
                    className='text-brand-strong hover:underline'
                  >
                    고객 {other}
                  </Link>
                ))}
              </DetailRow>
            )}
          </dl>
          <hr className='border-line' />
          <BusinessAreaLine
            workspaceId={workspaceId}
            registeredBusinessId={registeredBusinessId}
            businessName={name}
          />
        </div>
        <hr className='border-line @min-[34rem]:hidden' />
        <SharedCustomers
          workspaceId={workspaceId}
          registeredBusinessId={registeredBusinessId}
          businessName={name}
          today={today}
        />
        <div className='grid gap-4 @min-[34rem]:col-span-2'>
          <FirmLinks business={business} name={name} />
          <RevokeBusiness
            workspaceId={workspaceId}
            registeredBusinessId={registeredBusinessId}
            businessLabel={name}
            headingId={headingId}
          />
        </div>
      </div>
    </div>
  );
}

/** 그 업체의 값과 성적으로 가는 길이다. eaT 업체가 둘이면 어느 업체의 것인지 정할 수 없어 두지 않는다. */
function FirmLinks({
  business: { supplierPartyId, status },
  name
}: {
  readonly business: OperatorCustomerBusiness;
  readonly name: string;
}) {
  if (supplierPartyId === null || status === 'conflict') return null;
  return (
    <div className='grid grid-cols-2 gap-2'>
      <Button
        variant='outline'
        nativeButton={false}
        render={
          <Link href={buildFirmBrowseRoute(supplierPartyId)} aria-label={`값 보기, ${name}`} />
        }
      >
        값 보기
      </Button>
      <Button
        variant='outline'
        nativeButton={false}
        render={
          <Link href={buildFirmReviewRoute(supplierPartyId)} aria-label={`성적 보기, ${name}`} />
        }
      >
        성적 보기
      </Button>
    </div>
  );
}
