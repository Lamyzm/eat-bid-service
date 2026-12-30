/** @module 책임: 일괄 연장의 고객별 답을 연장한 고객, 앞서 보낸 요청으로 이미 연장한 고객, 연장하지 못한 고객·까닭으로 나눈다(admin-area §7.2). */
import type { Temporal } from '@eatbid/domain';

import type { BulkAccountPassExtensionResult } from '@/api/operator';
import { expiryText, rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';

type Item = BulkAccountPassExtensionResult['items'][number];
type ExtendedItem = Extract<Item, { readonly kind: 'extended' | 'already-extended' }>;

/** 같은 요청으로 이미 연장한 고객도 만료일이 늘어난 고객이다. */
export function isExtended(item: Item): item is ExtendedItem {
  return item.kind === 'extended' || item.kind === 'already-extended';
}

export interface BulkOutcome {
  readonly extended: readonly string[];
  /** 답만 잃은 앞 요청이 이미 연장했다. 그때의 기간으로 연장돼, 다시 보내며 고른 기간과 다를 수 있어 만료일을 함께 말한다. */
  readonly already: readonly { readonly workspaceId: string; readonly expiry: string }[];
  readonly failures: readonly { readonly workspaceId: string; readonly reason: string }[];
}

export function bulkOutcomeOf(
  result: BulkAccountPassExtensionResult,
  today: Temporal.PlainDate
): BulkOutcome {
  return {
    extended: result.items
      .filter((item) => item.kind === 'extended')
      .map(({ workspaceId }) => workspaceId),
    already: result.items.flatMap((item) =>
      item.kind === 'already-extended'
        ? [{ workspaceId: item.workspaceId, expiry: expiryText(item.endsAt, today) }]
        : []
    ),
    failures: result.items.flatMap((item) => {
      if (isExtended(item)) return [];
      const reason =
        item.kind === 'not-found' ? '고객이 없어요' : rejectionText(item.rejection, today);
      return [{ workspaceId: item.workspaceId, reason }];
    })
  };
}
