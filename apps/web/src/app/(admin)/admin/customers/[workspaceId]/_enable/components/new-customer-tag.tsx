/** @module 책임: 계정을 켜기 전 고객의 이름 곁 상태를 그린다 — 새 고객이면 `새 고객`, 새 고객에서 뺐거나 오래된 고객이면 `꺼짐`(admin-area §5). */
'use client';

import { useCustomerChanges } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-customer-changes';
import { ToneTag } from '@/shared/ui/tone-tag';

export function NewCustomerTag({ workspaceId }: { readonly workspaceId: string }) {
  const read = useCustomerChanges(workspaceId);
  switch (read.kind) {
    case 'reading':
      // 늦게 오는 태그가 곁의 글을 밀지 않게 가장 흔한 글의 폭을 잡아 둔다.
      return (
        <span aria-hidden className='invisible'>
          <ToneTag tone='brand'>새 고객</ToneTag>
        </span>
      );
    case 'failed':
      return null;
    case 'ready':
      return read.changes.newCustomer.state === 'new' ? (
        <ToneTag tone='brand'>새 고객</ToneTag>
      ) : (
        <ToneTag tone='neutral'>꺼짐</ToneTag>
      );
  }
}
