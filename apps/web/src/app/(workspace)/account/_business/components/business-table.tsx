/**
 * @module 책임: 사업장이 둘 이상일 때의 사업장 표 — 이름·사업자번호·투찰 기록·크롬 확장·주소 칸과 줄마다 `고치기`, 누르면 그 줄 아래로 펴지는
 * 주소 칸과 `목록에서 빼기`를 그린다(#1065 시안). 좁은 표에서는 뒤 칸을 숨기고 그 값을 이름 칸 둘째 줄에 보인다(09 §9.1 규칙 7).
 */
'use client';

import { Fragment, useState } from 'react';

import type { PrivateWorkspaceScope, RegisteredBusiness } from '@/api/account';
import { Button } from '@/shared/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import {
  businessAccessibleName,
  businessListName,
  businessNumberDisplay,
  supplierStatusShort
} from '../utils/registered-business-view';
import { BusinessLocationForm } from './business-location-form';
import { BusinessRevokeButton } from './business-revoke-button';

// kit 표는 숫자 칸 정렬(오른쪽)이 기본이다. 이 표의 칸은 글이라 왼쪽에 둔다.
const WIDE_ONLY = 'hidden text-left @[44rem]/table:table-cell';
const COLUMNS = 6;

/** 좁은 표 둘째 줄의 투찰 기록 말이다. 칸 머리가 없으므로 조사를 붙여 한 문장으로 읽히게 한다(소리 내 읽기 리뷰). */
function recordPhrase(business: RegisteredBusiness): string {
  switch (business.supplier.kind) {
    case 'linked':
      return '기록을 찾았어요';
    case 'unobserved':
      return '기록을 아직 못 찾았어요';
    case 'evidence-conflict':
      return '담당자가 기록을 확인하고 있어요';
  }
}

export function BusinessTable({
  businesses,
  connections,
  scope,
  canWrite
}: {
  readonly businesses: readonly RegisteredBusiness[];
  /** 사업장별 확장 연결 날짜다. 준비 상태를 못 읽었으면 null이라 칸에 `–`를 둔다. */
  readonly connections: ReadonlyMap<string, string | null> | null;
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Table density='kit' aria-label='등록한 사업장'>
      {/* 좁은 표는 이름 칸 하나만 남아 머리 줄이 `이름` 하나로 홀로 선다. 보이지 않게 두고 읽기 도구에는 남긴다. */}
      <TableHeader className='@max-[44rem]/table:sr-only'>
        <TableRow>
          <TableHead scope='col'>이름</TableHead>
          <TableHead scope='col' className={WIDE_ONLY}>
            사업자번호
          </TableHead>
          <TableHead scope='col' className={WIDE_ONLY}>
            투찰 기록
          </TableHead>
          <TableHead scope='col' className={WIDE_ONLY}>
            크롬 확장
          </TableHead>
          <TableHead scope='col' className={WIDE_ONLY}>
            주소
          </TableHead>
          {/* 고치기 칸은 단추 폭만 갖는다. 남는 폭은 앞 칸들이 나눠 가져 넓은 화면에서 주소 뒤에 큰 빈칸이 생기지 않는다(#317 리뷰). */}
          <TableHead scope='col' className='w-px whitespace-nowrap'>
            <span className='sr-only'>고치기</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {businesses.map((business, index) => {
          const name = businessListName(business, index);
          const number = businessNumberDisplay(business.businessNumber);
          const record = supplierStatusShort(business);
          const linked = business.supplier.kind === 'linked';
          const connectedOn = connections?.get(business.businessId) ?? null;
          const extension =
            connections === null ? '–' : connectedOn === null ? '연결 전' : `연결됨 ${connectedOn}`;
          const connected = connections !== null && connectedOn !== null;
          const address = business.location?.addressText ?? '없음';
          const isOpen = open === business.businessId;
          const panelId = `business-edit-${business.businessId}`;
          return (
            <Fragment key={business.businessId}>
              <TableRow>
                <TableHead
                  scope='row'
                  className={business.supplierLabel === null ? 'text-ink-3' : undefined}
                >
                  {name}
                  <TableCellSub className='@[44rem]/table:hidden'>
                    <span className='whitespace-nowrap'>{number}</span>
                    {' · '}
                    <span className='whitespace-nowrap'>{recordPhrase(business)}</span>
                    {' · '}
                    <span className='whitespace-nowrap'>확장 {extension}</span>
                  </TableCellSub>
                </TableHead>
                <TableCell className={WIDE_ONLY}>{number}</TableCell>
                <TableCell
                  className={`${WIDE_ONLY} ${linked ? 'text-brand-strong' : 'text-ink-3'}`}
                >
                  {record}
                </TableCell>
                <TableCell className={`${WIDE_ONLY} ${connected ? '' : 'text-ink-3'}`}>
                  {extension}
                </TableCell>
                <TableCell
                  className={`${WIDE_ONLY} ${business.location === null ? 'text-ink-3' : ''}`}
                >
                  {address}
                </TableCell>
                <TableCell className='w-px text-right whitespace-nowrap'>
                  <Button
                    type='button'
                    variant='neutral'
                    size='chip'
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    aria-label={`${name} ${number} 고치기`}
                    onClick={() => setOpen(isOpen ? null : business.businessId)}
                  >
                    고치기
                  </Button>
                </TableCell>
              </TableRow>
              {isOpen ? (
                <tr id={panelId}>
                  <td
                    colSpan={COLUMNS}
                    className='border-b border-line bg-surface px-cell-first py-3'
                  >
                    <section
                      aria-label={businessAccessibleName(business)}
                      className='flex flex-wrap items-end justify-between gap-3'
                    >
                      <div className='min-w-0 flex-1 basis-80'>
                        <BusinessLocationForm
                          business={business}
                          scope={scope}
                          canWrite={canWrite}
                        />
                      </div>
                      <BusinessRevokeButton business={business} scope={scope} canWrite={canWrite} />
                    </section>
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
