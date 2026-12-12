/**
 * @module 책임: 고객 한 명의 사업장마다 지금 값을 받는지 한 줄로 그린다 — 상호·사업자번호·eaT 업체·지금 상태·이번 달 넣은 공고와 `이 업체
 * 값 보기`·`성적 보기`(admin-area §6.4). 업체가 하나로 대조된 줄에만 링크가 있다. 같은 번호인 다른 고객과 그 조치는 상태 아래 따로 둔다(#473).
 * 줄마다 아래에 그 사업장과 같은 공고에 함께 넣은 고객을 잇는다(#707).
 */
import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import { Fragment } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { buildFirmBrowseRoute, buildFirmReviewRoute } from '@/routing/admin';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { ToneTag } from '@/shared/ui/tone-tag';
import { businessStatusLabel } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { businessNumberText, dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';

import { SharedCustomerRow } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/components/shared-customer-row';
import { SameNumberCell } from './same-number-cell';

const HEAD = 'px-3 text-label font-medium text-ink-3';
const COLUMN_COUNT = 6;

function supplierText(business: OperatorCustomerBusiness): string {
  if (business.status === 'conflict') return 'eaT 업체가 둘';
  return business.supplierPartyId === null ? '못 찾음' : '연결됨';
}

export function BusinessTable({
  workspaceId,
  businesses,
  today
}: {
  readonly workspaceId: string;
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly today: Temporal.PlainDate;
}) {
  return (
    <section aria-labelledby='business-title' className='rounded-panel bg-panel'>
      <h2 id='business-title' tabIndex={-1} className='px-3.5 pt-4 pb-1.5 text-body font-bold'>
        사업장
      </h2>
      {businesses.length === 0 ? (
        <p className='px-3.5 pb-4 text-body text-ink-3'>사업장이 없어요</p>
      ) : (
        <Table className='text-body'>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead scope='col' className={HEAD}>
                사업장
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                사업자번호
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                eaT 업체
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                지금
              </TableHead>
              {/* 1366 폭에서 표가 왼쪽 칸(630px) 안에 다 들어가도록 머리를 접는다(#885). 값은 숫자 하나라 칸이 넓을 까닭이 없다. */}
              <TableHead
                scope='col'
                className={`${HEAD} min-w-20 text-right text-balance whitespace-normal`}
              >
                이번 달 넣은 공고
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                <span className='sr-only'>링크</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {businesses.map((business) => {
              const status = businessStatusLabel(business.status);
              const label = business.label ?? '상호 모름';
              return (
                <Fragment key={business.registeredBusinessId}>
                  <TableRow className='h-14 border-0'>
                    {/* 상호는 길이가 제각각이라 접히게 둔다 — 접지 않으면 긴 상호 하나가 표를 넓혀 오른쪽 링크가 가로로 밀린다(#885). */}
                    <TableCell className='min-w-24 px-3 break-keep whitespace-normal'>
                      {/* 띄어쓰기 없는 긴 상호만 글자에서 꺾는다. 칸 전체에 걸면 칸 최소 폭이 무너져 등록일이 두 줄로 갈린다(#885). */}
                      <b className='wrap-anywhere'>{label}</b>
                      <span className='block text-label whitespace-nowrap text-ink-3 tabular-nums'>
                        {dateText(kstDateOfText(business.registeredAt), today)} 등록
                      </span>
                    </TableCell>
                    <TableCell className='px-3 text-ink-2 tabular-nums'>
                      {businessNumberText(business.businessNumber)}
                    </TableCell>
                    <TableCell className='px-3'>{supplierText(business)}</TableCell>
                    <TableCell className='px-3'>
                      <span className='flex flex-col items-start gap-1'>
                        <ToneTag tone={status.tone}>{status.text}</ToneTag>
                        <SameNumberCell
                          workspaceId={workspaceId}
                          registeredBusinessId={business.registeredBusinessId}
                          businessLabel={label}
                          headingId='business-title'
                          sameNumberWorkspaceIds={business.sameNumberWorkspaceIds}
                        />
                      </span>
                    </TableCell>
                    <TableCell className='px-3 text-right tabular-nums'>
                      {business.monthBidCount}
                    </TableCell>
                    <TableCell className='px-3'>
                      {business.supplierPartyId === null ||
                      business.status === 'conflict' ? null : (
                        // 링크 둘을 위아래로 쌓아 칸 폭을 줄인다 — 나란히 두면 1366 폭에서 표가 판보다 넓어져 가로로 밀린다(#885).
                        <div className='flex flex-col items-start'>
                          <Link
                            href={buildFirmBrowseRoute(business.supplierPartyId)}
                            className='inline-flex h-7 items-center text-label font-semibold whitespace-nowrap text-brand-strong hover:underline'
                          >
                            이 업체 값 보기<span className='sr-only'> {label}</span>
                          </Link>
                          <Link
                            href={buildFirmReviewRoute(business.supplierPartyId)}
                            className='inline-flex h-7 items-center text-label font-semibold whitespace-nowrap text-brand-strong hover:underline'
                          >
                            성적 보기<span className='sr-only'> {label}</span>
                          </Link>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                  <SharedCustomerRow
                    workspaceId={workspaceId}
                    registeredBusinessId={business.registeredBusinessId}
                    // 함께 넣은 고객 문장에서는 이 이름이 주어다. 상호를 모르면 `상호 모름 공고 16건`이 `상호를 모르는 공고`로 읽혀
                    // 값 자리 말(`상호 모름`) 대신 `이 사업장`을 쓴다.
                    businessName={business.label ?? '이 사업장'}
                    businessTitle={business.label ?? businessNumberText(business.businessNumber)}
                    columnCount={COLUMN_COUNT}
                    today={today.toString()}
                  />
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
