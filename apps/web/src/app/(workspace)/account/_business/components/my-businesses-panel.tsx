/**
 * @module 책임: 내 계정 사업장 판 — 머리(`사업장 N곳` + 추가 칸), 목록 조회 상태(뼈대·실패·빈 목록)와, 한 곳이면 카드·여럿이면 표로 고르는 일을
 * 소유한다(#1065 시안, 와이어 내 계정 A안 #317). 사업장별 확장 연결 날짜는 준비 상태 조회(같은 캐시)에서 붙인다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import {
  accountQueries,
  type MyBusinessesV1Response,
  type PrivateWorkspaceScope,
  type RegisteredBusiness
} from '@/api/account';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { extensionRow } from '@/app/(workspace)/account/_utils/readiness-view';
import {
  businessAccessibleName,
  businessListName,
  businessNumberDisplay,
  supplierStatusShort
} from '../utils/registered-business-view';
import { BusinessLocationForm } from './business-location-form';
import { BusinessRegisterForm } from './business-register-form';
import { BusinessRevokeButton } from './business-revoke-button';
import { BusinessTable } from './business-table';

function BusinessCard({
  business,
  connectedOn,
  scope,
  canWrite
}: {
  readonly business: RegisteredBusiness;
  /** 확장 연결 날짜다. undefined면 준비 상태를 못 읽어 모른다. */
  readonly connectedOn: string | null | undefined;
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}) {
  const linked = business.supplier.kind === 'linked';
  return (
    <section
      aria-label={businessAccessibleName(business)}
      className='flex flex-wrap gap-x-8 gap-y-4 rounded-control border border-line p-4'
    >
      <dl className='grid flex-1 basis-72 grid-cols-[5.5rem_minmax(0,1fr)] gap-y-2.5 text-body'>
        <dt className='text-ink-3'>이름</dt>
        <dd
          data-slot='business-name'
          className={business.supplierLabel === null ? 'text-ink-3' : 'font-bold'}
        >
          {businessListName(business, 0)}
        </dd>
        <dt className='text-ink-3'>사업자번호</dt>
        <dd className='font-mono'>{businessNumberDisplay(business.businessNumber)}</dd>
        <dt className='text-ink-3'>투찰 기록</dt>
        <dd className={linked ? 'font-semibold text-brand-strong' : 'text-ink-2'}>
          {supplierStatusShort(business)}
        </dd>
        <dt className='text-ink-3'>크롬 확장</dt>
        <dd className={connectedOn ? undefined : 'text-ink-2'}>
          {connectedOn === undefined
            ? '–'
            : connectedOn === null
              ? '연결 전'
              : `연결됨 ${connectedOn}`}
        </dd>
      </dl>
      <div className='grid flex-1 basis-72 content-start gap-3'>
        <BusinessLocationForm business={business} scope={scope} canWrite={canWrite} />
        <div className='justify-self-end'>
          <BusinessRevokeButton business={business} scope={scope} canWrite={canWrite} />
        </div>
      </div>
    </section>
  );
}

function Body({
  data,
  connections,
  scope,
  canWrite
}: {
  readonly data: MyBusinessesV1Response;
  readonly connections: ReadonlyMap<string, string | null> | null;
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}) {
  const [first] = data.businesses;
  if (first === undefined) {
    return <p className='text-body text-ink-3'>아직 등록한 사업장이 없어요</p>;
  }
  if (data.businesses.length === 1) {
    return (
      <BusinessCard
        business={first}
        connectedOn={connections === null ? undefined : (connections.get(first.businessId) ?? null)}
        scope={scope}
        canWrite={canWrite}
      />
    );
  }
  return (
    <BusinessTable
      businesses={data.businesses}
      connections={connections}
      scope={scope}
      canWrite={canWrite}
    />
  );
}

export function MyBusinessesPanel({
  scope,
  canWrite
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
}) {
  const businesses = useQuery(accountQueries.businesses(scope));
  const readiness = useQuery(accountQueries.readiness(scope));
  const connections =
    readiness.data === undefined ? null : extensionRow(readiness.data.businesses).byBusiness;
  const count = businesses.data?.businesses.length;

  return (
    <section aria-labelledby='businesses-title' className='grid gap-3 rounded-panel bg-panel p-5'>
      {/* 추가 칸은 판 머리 오른쪽에 늘 같은 부품으로 선다. 첫 등록으로 빈 판이 표가 되어도 부품이 다시 붙지 않아 `등록했어요` 알림이 남는다
          (#1065 B10). 사업장이 없으면 그 단추가 지금 할 일이라 파란 주 단추다. */}
      <div className='flex flex-wrap items-start justify-between gap-x-6 gap-y-3'>
        <h2 id='businesses-title' className='pt-2 text-body font-bold'>
          {count === undefined || count === 0 ? '사업장' : `사업장 ${count}곳`}
        </h2>
        <div className='w-full max-w-md'>
          <BusinessRegisterForm
            scope={scope}
            canWrite={canWrite}
            primary={count === 0}
            awaitingPass={readiness.data?.pass.state === 'none'}
          />
        </div>
      </div>
      {businesses.isPending ? <Skeleton className='h-24 w-full' /> : null}
      {businesses.isError ? (
        // 실패를 빈 목록으로 바꾸지 않는다. 사용자가 복구를 시작할 control을 같은 자리에 둔다.
        <ReadFailure subject='저장된 정보' onRetry={() => void businesses.refetch()} />
      ) : null}
      {businesses.data === undefined ? null : (
        <Body data={businesses.data} connections={connections} scope={scope} canWrite={canWrite} />
      )}
    </section>
  );
}
