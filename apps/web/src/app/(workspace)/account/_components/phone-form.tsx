/** @module 책임: 연락받을 번호를 적거나 바꾸는 폼을 그린다. 로그인과 연락처 칸과 이용권 칸이 함께 쓴다. 저장했다는 글과 실패 글은 늘 잡아 둔 한 줄에 선다. */
'use client';

import { useAccountScope } from '../_hooks/use-account-scope';
import { usePhoneForm } from '../_hooks/use-phone-form';
import { contactPhoneError, savedText } from '../_utils/contact-phone-input';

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
        {/* 한 줄 높이를 미리 비워 두고, 칸의 오류 글이 뜨면 그 자리를 내준다. */}
        <div className='-mt-1 min-h-lh text-label font-semibold peer-data-[invalid=true]:hidden'>
          <p role='alert'>
            {save.isError ? '번호를 저장하지 못했어요. 다시 시도해 주세요.' : null}
          </p>
          <p role='status'>
            {save.isSuccess ? savedText(save.variables) : null}
            {canWrite ? null : '번호는 관리자만 바꿀 수 있어요.'}
          </p>
        </div>
        <form.SubmitButton
          loading={save.isPending}
          loadingLabel='저장 중…'
          disabled={!canWrite}
          className='bg-tile-ink text-tile-ground hover:bg-tile-ink/90'
        >
          {savedPhone === null ? '번호 적기' : '번호 바꾸기'}
        </form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}
