/** @module 책임: 연락받을 번호를 적거나 바꾸는 폼을 그린다. 저장했다는 글과 실패 글은 늘 잡아 둔 한 줄에 선다. */
'use client';

import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { usePhoneForm } from '../hooks/use-phone-form';
import { contactPhoneError } from '../utils/contact-phone-input';

export function PhoneForm({ savedPhone }: { readonly savedPhone: string | null }) {
  const { canWrite } = useAccountScope();
  const { form, save } = usePhoneForm(savedPhone);
  return (
    <form.AppForm>
      <form.FormFrame blocked={save.isPending} className='grid w-full max-w-sm gap-3'>
        <form.AppField
          name='phone'
          validators={{ onSubmit: ({ value }) => contactPhoneError(value, savedPhone) }}
        >
          {(field) => (
            <field.TextField
              label='연락받을 번호'
              fieldClassName='peer gap-2'
              type='tel'
              inputMode='tel'
              autoComplete='tel'
              maxLength={24}
              placeholder='010-0000-0000'
              className='bg-panel font-bold tabular-nums'
              disabled={!canWrite}
            />
          )}
        </form.AppField>
        <form.SubmitButton
          loading={save.isPending}
          loadingLabel='저장 중…'
          disabled={!canWrite}
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          {savedPhone === null ? '번호 적기' : '번호 바꾸기'}
        </form.SubmitButton>
        <div className='min-h-lh text-label font-semibold peer-data-[invalid=true]:hidden'>
          <p role='alert'>
            {save.isError ? '번호를 저장하지 못했어요. 다시 시도해 주세요.' : null}
          </p>
          <p role='status'>
            {save.isSuccess ? '저장했어요' : null}
            {canWrite ? null : '번호는 관리자만 바꿀 수 있어요.'}
          </p>
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
