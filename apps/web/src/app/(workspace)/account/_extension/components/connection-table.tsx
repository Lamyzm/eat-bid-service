/** @module 책임: 사업장마다 크롬 확장이 연결됐는지와 연결된 날을 표로 그린다. 이름은 등록한 사업장에서 가져오고, 못 읽었으면 등록 차례로 부른다. */
'use client';

import type { MyReadinessBusiness } from '@/api/account';
import { shortFirmName } from '@/shared/lib/short-firm-name';
import { EmptyState } from '@/shared/ui/empty-state';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/shared/ui/expand-board/sheet-table';
import { useBusinesses } from '@/app/(workspace)/account/_hooks/use-account-reads';
import { valueOrNull } from '@/app/(workspace)/account/_utils/read-state';
import { connectionDays, connectionText } from '@/app/(workspace)/account/_utils/readiness-view';

export function ConnectionTable({
  connections
}: {
  readonly connections: readonly MyReadinessBusiness[];
}) {
  const listed = valueOrNull(useBusinesses())?.businesses ?? [];
  const labels = new Map(listed.map((business) => [business.businessId, business.supplierLabel]));
  const days = connectionDays(connections);
  if (connections.length === 0) return <EmptyState title='아직 등록한 사업장이 없어요' />;
  return (
    <SheetTable aria-label='사업장별 연결'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>사업장</TableHead>
          <TableHead scope='col'>크롬 확장</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {connections.map(({ businessId }, index) => {
          const label = labels.get(businessId);
          const day = days.get(businessId) ?? null;
          return (
            <TableRow key={businessId}>
              <TableHead scope='row' className='font-bold'>
                {label == null ? `${index + 1}번 사업장` : shortFirmName(label)}
              </TableHead>
              <TableCell className={day === null ? 'text-brand-strong' : undefined}>
                {connectionText(day)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </SheetTable>
  );
}
