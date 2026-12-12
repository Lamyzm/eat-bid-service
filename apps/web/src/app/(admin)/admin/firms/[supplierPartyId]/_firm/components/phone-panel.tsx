/**
 * @module 책임: 운영자가 적는 업체 전화번호 판 — 지금 번호, 적기·비우기, 번호를 찾을 지도 검색 링크(새 창) — 을 그린다(admin-ia spec §1.4,
 * README §5.4). 현재값만 두고 이력은 없다. 전화 걸기·문자 단추는 없다. 번호 칸의 값과 저장·비우기 연결은 `useFirmPhoneForm`이 소유한다
 * (ADR 0023, #868).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useRef } from 'react';

import { phoneNumberInputSchema, type OperatorFirmPhone } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { useFirmPhoneForm } from '../hooks/use-firm-phone-form';
import type { MapSearch } from '../utils/present-firm';

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;
const CHECK_NUMBER = '전화번호를 다시 확인해 주세요';

interface PhonePanelProps {
  readonly supplierPartyId: string;
  readonly phone: OperatorFirmPhone | null;
  readonly mapSearch: MapSearch | null;
  readonly today: Temporal.PlainDate;
}

export function PhonePanel({ supplierPartyId, phone, mapSearch, today }: PhonePanelProps) {
  const id = useId();
  const { form, saving, clearing, failed, clearNumber } = useFirmPhoneForm(supplierPartyId, phone);
  // 비우면 `비우기` 단추가 사라진다. 초점은 번호 칸으로 옮긴다.
  const numberInput = useRef<HTMLInputElement>(null);

  return (
    <section
      aria-labelledby={`${id}-title`}
      className='grid gap-2.5 rounded-panel bg-panel px-3.5 py-4 text-body'
    >
      <h2 id={`${id}-title`} className='font-bold'>
        전화번호
      </h2>
      <form.AppForm>
        <form.FormFrame blocked={saving} aria-label='업체 전화번호 저장' className='grid gap-2'>
          <form.AppField
            name='number'
            validators={{
              onSubmit: ({ value }) =>
                phoneNumberInputSchema.safeParse(value.trim()).success ? undefined : CHECK_NUMBER
            }}
          >
            {(field) => (
              <field.TextField
                ref={numberInput}
                label='업체 전화번호'
                labelClassName='sr-only'
                inputMode='tel'
                autoComplete='off'
                placeholder={phone === null ? '번호 없음' : undefined}
                description={
                  phone === null ? undefined : (
                    <span className='text-label text-ink-3 tabular-nums'>
                      {momentText(phone.updatedAt, today)} 저장
                    </span>
                  )
                }
                actions={
                  <>
                    <form.SubmitButton variant='outline' size='sm' loading={saving}>
                      저장
                    </form.SubmitButton>
                    {phone === null ? null : (
                      <LoadingButton
                        type='button'
                        variant='outline'
                        size='sm'
                        loading={clearing}
                        onClick={() => clearNumber(() => numberInput.current?.focus())}
                      >
                        비우기
                      </LoadingButton>
                    )}
                  </>
                }
              />
            )}
          </form.AppField>
          {failed ? (
            <p role='alert' className='text-label text-danger'>
              {SAVE_FAILED}
            </p>
          ) : null}
        </form.FormFrame>
      </form.AppForm>
      {mapSearch === null ? null : (
        <a
          href={mapSearch.href}
          target='_blank'
          rel='noopener noreferrer'
          className='inline-flex items-center gap-1 justify-self-start text-label font-semibold text-brand-strong hover:underline'
        >
          지도에서 찾기 · {mapSearch.text}
          <Icons.externalLink aria-hidden className='size-3.5' />
          <span className='sr-only'>(새 창)</span>
        </a>
      )}
    </section>
  );
}
