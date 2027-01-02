/** @module 책임: 출처 없이 적힌 번호에 통화 전에 고른 출처를 저장한다. 그사이 번호가 바뀌었으면 저장하지 않고 새 번호를 읽어 보인다(#1693). */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { useFirmPhoneForm } from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/hooks/use-firm-phone-form';
import { useSetPhone } from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/hooks/use-firm';
import { notifyFailure } from '@/shared/ui/notify';

const TOAST = 'operator-firm-phone';

interface PhoneWithoutSource {
  readonly phoneNumber: string;
  readonly updatedAt: string;
}

export function usePhoneSource(supplierPartyId: string, phone: PhoneWithoutSource) {
  const save = useSetPhone(supplierPartyId);
  const form = useFirmPhoneForm(
    { phoneNumber: phone.phoneNumber, source: null },
    {
      onEdit: () => {},
      onSubmit: (next) =>
        save.mutate(
          { phone: next, seenUpdatedAt: phone.updatedAt },
          {
            onSuccess: ({ kind }) => {
              if (kind === 'changed-meanwhile')
                notifyFailure('다른 담당자가 번호를 먼저 바꿔서 저장하지 못했어요', { id: TOAST });
            },
            onError: () => notifyFailure(customerStateCopy('cell.save-failed').title, { id: TOAST })
          }
        )
    }
  );
  return { form, saving: save.isPending };
}
