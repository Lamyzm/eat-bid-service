/**
 * @module 책임: 운영자가 적는 업체 전화번호 판 — 지금 번호, 적기·비우기, 번호를 찾을 지도 검색 링크(새 창) — 을 그린다(admin-ia spec §1.4,
 * README §5.4). 현재값만 두고 이력은 없다. 전화 걸기·문자 단추는 없다. 번호 칸의 값·오류는 TanStack Form(`useAppForm`)이 소유한다
 * (ADR 0023).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';

import { phoneNumberInputSchema, type OperatorFirmPhone } from '@/api/operator';
import { Field, FieldError, FieldLabel } from '@/shared/ui/field';
import { useAppForm, useFieldContext, useFieldWiring } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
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
  const save = useSetPhone(supplierPartyId);
  const clear = useClearPhone(supplierPartyId);
  const failed = save.isError || clear.isError;
  // 비우면 `비우기` 단추가 사라진다. 초점은 번호 칸으로 옮긴다.
  const numberInput = useRef<HTMLInputElement>(null);
  const form = useAppForm({
    defaultValues: { number: phone?.phoneNumber ?? '' },
    onSubmit: ({ value, formApi }) => {
      if (save.isPending) return;
      // 칸의 꼴 규칙은 계약의 `phoneNumberInputSchema`가 정한다(칸 검증기가 먼저 막는다). 적은 표기를 정본 꼴로 맞춰 보낸다.
      const parsed = phoneNumberInputSchema.safeParse(value.number.trim());
      if (!parsed.success) return;
      clear.reset();
      save.mutate(parsed.data, {
        onSuccess: (firm) => formApi.reset({ number: firm.phone?.phoneNumber ?? '' })
      });
    }
  });
  // 판을 다시 읽어 번호가 바뀌면(다른 탭에서 적음) 칸도 그 번호로 맞춘다. 폼의 기본값 갱신은 손대지 않은 칸에만 닿아 직접 맞춘다.
  const current = phone?.phoneNumber ?? '';
  useEffect(() => {
    form.reset({ number: current });
  }, [form, current]);

  return (
    <section
      aria-labelledby={`${id}-title`}
      className='grid gap-2.5 rounded-panel bg-panel px-3.5 py-4 text-body'
    >
      <h2 id={`${id}-title`} className='font-bold'>
        전화번호
      </h2>
      <form.AppForm>
        <form.FormFrame aria-label='업체 전화번호 저장' className='grid gap-2'>
          <form.AppField
            name='number'
            validators={{
              onSubmit: ({ value }) =>
                phoneNumberInputSchema.safeParse(value.trim()).success ? undefined : CHECK_NUMBER
            }}
          >
            {() => (
              <PhoneNumberField
                inputRef={numberInput}
                placeholder={phone === null ? '번호 없음' : undefined}
                actions={
                  <>
                    <form.SubmitButton variant='outline' size='sm' loading={save.isPending}>
                      저장
                    </form.SubmitButton>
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
                              form.reset({ number: '' });
                              numberInput.current?.focus();
                            }
                          });
                        }}
                      >
                        비우기
                      </LoadingButton>
                    )}
                  </>
                }
                note={
                  phone === null ? null : (
                    <p className='text-label text-ink-3 tabular-nums'>
                      {momentText(phone.updatedAt, today)} 저장
                    </p>
                  )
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

interface PhoneNumberFieldProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly placeholder: string | undefined;
  /** 번호 칸 오른쪽 한 줄에 서는 저장·비우기 단추다. */
  readonly actions: ReactNode;
  /** 칸 아래, 오류 글보다 먼저 서는 저장 시각 줄이다. */
  readonly note: ReactNode;
}

/**
 * 번호 칸이다. 단추가 칸과 한 줄에 서고 저장 시각이 오류 글보다 먼저 서야 해서 `TextField` 대신 칸 연결(`useFieldWiring`)만 빌려
 * 직접 그린다.
 */
function PhoneNumberField({ inputRef, placeholder, actions, note }: PhoneNumberFieldProps) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(false);
  return (
    <Field data-invalid={wiring.invalid || undefined}>
      <FieldLabel id={wiring.labelId} htmlFor={wiring.inputId} className='sr-only'>
        업체 전화번호
      </FieldLabel>
      <div className='flex gap-2'>
        <Input
          ref={inputRef}
          id={wiring.inputId}
          name={field.name}
          inputMode='tel'
          autoComplete='off'
          value={field.state.value}
          placeholder={placeholder}
          aria-invalid={wiring.invalid || undefined}
          aria-describedby={wiring.describedBy}
          onChange={(event) => field.handleChange(event.target.value)}
        />
        {actions}
      </div>
      {note}
      <FieldError id={wiring.errorId} errors={wiring.messages} />
    </Field>
  );
}
