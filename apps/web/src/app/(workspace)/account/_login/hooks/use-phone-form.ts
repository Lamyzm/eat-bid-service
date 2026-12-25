/** @module 책임: 연락받을 번호 폼(한 칸)을 정의하고 저장 명령에 잇는다. 저장된 번호와 같으면 보내지 않는다. */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { accountQueries, putMyContactPhone } from '@/api/account';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { useAppForm } from '@/shared/ui/form';

import { contactPhoneChange } from '../utils/contact-phone-input';

export function usePhoneForm(savedPhone: string | null) {
  const client = useQueryClient();
  const { scope } = useAccountScope();
  const save = useMutation({
    mutationFn: (phoneNumber: string | null) => putMyContactPhone({ phoneNumber }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: accountQueries.contactPhone(scope).queryKey })
  });
  const form = useAppForm({
    defaultValues: { phone: savedPhone ?? '' },
    listeners: {
      // 저장했다는 글은 다시 고치기 시작하면 거둔다.
      onChange: () => {
        if (!save.isIdle && !save.isPending) save.reset();
      }
    },
    onSubmit: ({ value }) => {
      const change = contactPhoneChange(value.phone, savedPhone);
      if (change.kind === 'save') save.mutate(change.phoneNumber);
    }
  });
  return { form, save };
}
