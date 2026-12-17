/**
 * @module 책임: 활성 워크스페이스의 등록 사업자 목록 조회 상태와 등록·위치 편집 진입을 한 화면으로 조립하고, 등록 칸과 목록 사이에
 * 끼울 자리(크롬 확장 줄)를 연다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  businessAccessibleName,
  businessNameText,
  businessNumberDisplay,
  supplierStatusText
} from '../_model/registered-business-view';
import { BusinessLocationForm } from './business-location-form';
import { BusinessRevokeButton } from './business-revoke-button';
import { BusinessRegisterForm } from './business-register-form';

interface MyBusinessesPanelProps {
  readonly scope: PrivateWorkspaceScope;
  readonly canWrite: boolean;
  /**
   * 등록 칸 바로 아래, 목록 위에 그린다. 목록 뒤에 두면 사업장이 열 곳을 넘을 때 화면 몇 장 아래로 밀려 사장님이 찾지 못한다(#1065).
   */
  readonly afterRegister?: ReactNode;
}

export function MyBusinessesPanel({ scope, canWrite, afterRegister = null }: MyBusinessesPanelProps) {
  const businesses = useQuery(accountQueries.businesses(scope));

  return (
    <div className='grid gap-4'>
      <Card>
        <CardHeader>
          <CardTitle className='text-base'>사업자등록번호를 넣어 주세요</CardTitle>
          {/* 설명 글은 두지 않는다(admin-area §5). 등록할 수 없는 계정에만 그 사실을 말한다. */}
          {canWrite ? null : (
            <CardDescription>등록과 주소 변경은 관리자만 할 수 있어요.</CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <BusinessRegisterForm scope={scope} canWrite={canWrite} />
        </CardContent>
      </Card>

      {afterRegister}

      <Card>
        <CardHeader>
          <CardTitle className='text-base'>등록된 사업자</CardTitle>
        </CardHeader>
        <CardContent className='grid gap-4'>
          {businesses.isPending ? <Skeleton className='h-20 w-full' /> : null}
          {businesses.isError ? (
            // 실패를 빈 목록으로 바꾸지 않는다. 사용자가 복구를 시작할 control을 같은 자리에 둔다.
            <ReadFailure subject='저장된 정보' onRetry={() => void businesses.refetch()} />
          ) : null}
          {businesses.data?.businesses.length === 0 ? (
            <p className='text-sm text-muted-foreground'>아직 등록한 사업자가 없습니다.</p>
          ) : null}
          {businesses.data?.businesses.map((business) => (
            <section
              key={business.businessId}
              aria-label={businessAccessibleName(business)}
              className='grid gap-2 rounded-md border p-3'
            >
              {/* 빼기는 업체명·번호 줄 오른쪽 끝에 둔다. 배지와 같은 줄에 두면 좁은 화면에서 배지의 일부처럼 읽힌다. */}
              <div className='flex flex-wrap items-start justify-between gap-2'>
                <div className='flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                  {businessNameText(business) === null ? null : (
                    <span data-slot='business-name' className='text-sm font-semibold'>
                      {businessNameText(business)}
                    </span>
                  )}
                  <span className='font-mono text-sm'>
                    {businessNumberDisplay(business.businessNumber)}
                  </span>
                </div>
                <BusinessRevokeButton business={business} scope={scope} canWrite={canWrite} />
              </div>
              <div>
                <Badge variant={business.supplier.kind === 'linked' ? 'secondary' : 'outline'}>
                  {supplierStatusText(business)}
                </Badge>
              </div>
              <BusinessLocationForm business={business} scope={scope} canWrite={canWrite} />
            </section>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
