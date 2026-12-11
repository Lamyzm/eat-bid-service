/**
 * @module 책임: 운영자가 적는 업체 전화번호 판 — 지금 번호, 적기·비우기, 번호를 찾을 지도 검색 링크(새 창) — 을 그린다(admin-ia spec §1.4,
 * README §5.4). 현재값만 두고 이력은 없다. 전화 걸기·문자 단추는 없다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useRef, useState } from 'react';

import { phoneNumberInputSchema, type OperatorFirmPhone } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';

import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { useClearPhone, useSetPhone } from '../hooks/use-firm';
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
  const [text, setText] = useState(phone?.phoneNumber ?? '');
  // 판을 다시 읽어 번호가 바뀌면(다른 탭에서 적음) 칸도 그 번호로 맞춘다.
  const [shown, setShown] = useState(phone?.phoneNumber ?? null);
  if ((phone?.phoneNumber ?? null) !== shown) {
    setShown(phone?.phoneNumber ?? null);
    setText(phone?.phoneNumber ?? '');
  }
  const [invalid, setInvalid] = useState(false);
  const save = useSetPhone(supplierPartyId);
  const clear = useClearPhone(supplierPartyId);
  const failed = save.isError || clear.isError;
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
      <form
        aria-label='업체 전화번호 저장'
        className='grid gap-2'
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) return;
          // 칸의 꼴 규칙은 계약의 `phoneNumberInputSchema`가 정한다. 적은 표기를 정본 꼴로 맞춰 보낸다.
          const parsed = phoneNumberInputSchema.safeParse(text.trim());
          setInvalid(!parsed.success);
          if (!parsed.success) return;
          clear.reset();
          save.mutate(parsed.data, { onSuccess: (firm) => setText(firm.phone?.phoneNumber ?? '') });
        }}
      >
        <Label htmlFor={`${id}-number`} className='sr-only'>
          업체 전화번호
        </Label>
        <div className='flex gap-2'>
          <Input
            ref={numberInput}
            id={`${id}-number`}
            inputMode='tel'
            autoComplete='off'
            value={text}
            placeholder={phone === null ? '번호 없음' : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? `${id}-number-invalid` : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setInvalid(false);
            }}
          />
          <LoadingButton type='submit' variant='outline' size='sm' loading={save.isPending}>
            저장
          </LoadingButton>
          {phone === null ? null : (
            <LoadingButton
              type='button'
              variant='outline'
              size='sm'
              loading={clear.isPending}
              onClick={() => {
                save.reset();
                clear.mutate(undefined, {
                  onSuccess: () => {
                    setText('');
                    numberInput.current?.focus();
                  }
                });
              }}
            >
              비우기
            </LoadingButton>
          )}
        </div>
        {phone === null ? null : (
          <p className='text-label text-ink-3 tabular-nums'>
            {momentText(phone.updatedAt, today)} 저장
          </p>
        )}
        {invalid ? (
          <p id={`${id}-number-invalid`} role='alert' className='text-label text-danger'>
            {CHECK_NUMBER}
          </p>
        ) : null}
        {failed ? (
          <p role='alert' className='text-label text-danger'>
            {SAVE_FAILED}
          </p>
        ) : null}
      </form>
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
