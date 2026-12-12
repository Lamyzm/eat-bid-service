/**
 * @module 책임: 연락 기록 판 위의 저장 한 줄 — 연락 방법·내용·다시 연락할 날·`저장` — 을 그린다(admin-ia spec §1.3, README §5.3).
 * 폼 값과 남기기 연결은 `useNoteForm`이 소유하고, 이 파일은 칸과 빠짐 글만 그린다(ADR 0023, #868). 잡힌 날이 오늘이거나 지났으면 새 날이나
 * `정하지 않음`(날 비우기)을 골라야 남는다. 고르지 않고 누르면 날 칸 아래에서 말한다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useState } from 'react';

import {
  maxOperatorNoteBodyLength,
  type OperatorNoteChannel,
  type OperatorNoteTarget
} from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { FieldError } from '@/shared/ui/field';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { useNoteForm } from '../hooks/use-note-form';
import {
  draftFollowUpChoice,
  draftFollowUpPick,
  followUpPicks,
  pickedDate,
  type FollowUpPick,
  type FollowUpStanding
} from '../utils/follow-up';
import { CHANNEL_TEXT } from '../utils/present-note';

const CHANNELS: readonly OperatorNoteChannel[] = ['phone', 'message', 'memo'];
const CHOOSE_FOLLOW_UP = '다시 연락할 날을 선택해 주세요';
const CHOOSE_CHANNEL = '연락 방법을 선택해 주세요';
const WRITE_BODY = '내용을 적어 주세요';
// 실패 문장은 상태 사전에서 가져온다(apps/web AGENTS 화면 상태). 다시 누르기는 `저장` 단추가 맡는다.
const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

const PICK_TEXT: Readonly<Record<FollowUpPick, string>> = {
  keep: '그대로',
  plus3: '3일 뒤',
  plus7: '7일 뒤',
  pick: '날짜 선택',
  // 날을 비운다. 잡힌 날이 없을 때의 `그대로`와 결과가 같아 같은 말로 부른다(업체 화면 `영업 안 함`과 헷갈리지 않게).
  clear: '정하지 않음'
};

interface NoteFormProps {
  readonly target: OperatorNoteTarget;
  /**
   * 다시 연락할 날 칸을 두지 않는다. `영업 안 함`이 켜진 업체가 그렇다 — 켜면 날이 비고 켜진 동안 서버가 새 날을 받지 않는다. 기록은 날 없이 남는다.
   */
  readonly followUpClosed?: boolean;
  readonly standing: FollowUpStanding;
  readonly today: Temporal.PlainDate;
}

export function NoteForm({ target, followUpClosed = false, standing, today }: NoteFormProps) {
  const id = useId();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { form, saving, serverAsked, failed, forgetServerAnswer } = useNoteForm({
    target,
    followUpClosed,
    standing,
    today
  });
  const tomorrow = today.add({ days: 1 });

  const choicesOf = (chosen: Temporal.PlainDate | null) =>
    followUpPicks(standing).map((value) => {
      const date =
        value === 'keep'
          ? standing.kind === 'ahead'
            ? dateText(standing.on, today)
            : undefined
          : value === 'clear'
            ? undefined
            : pickedDate(value, today, chosen);
      return {
        value,
        // 잡힌 날이 없을 때 `그대로`는 무엇을 두는지 말하지 못한다. 결과(날을 잡지 않음)로 부른다.
        label: value === 'keep' && standing.kind === 'none' ? '정하지 않음' : PICK_TEXT[value],
        hint:
          date === undefined || date === null
            ? undefined
            : typeof date === 'string'
              ? date
              : dateText(date, today)
      };
    });

  return (
    <form.AppForm>
      {/* 틀린 제출이면 첫 틀린 칸으로 초점이 간다. 칩 칸(연락 방법·날)이면 고른 칩, 없으면 첫 칩이 받는다. */}
      <form.FormFrame
        blocked={saving}
        aria-label='연락 기록 저장'
        className='grid gap-3.5 px-3.5 pb-4'
      >
        <form.AppField
          name='channel'
          validators={{ onSubmit: ({ value }) => (value === null ? CHOOSE_CHANNEL : undefined) }}
        >
          {(field) => (
            <div className='grid gap-1.5'>
              <span
                id={`${id}-channel`}
                className={cn(
                  'text-label',
                  field.state.meta.errors.length > 0 ? 'text-destructive' : 'text-ink-2'
                )}
              >
                연락 방법
              </span>
              <ChoiceChips
                labelledBy={`${id}-channel`}
                describedBy={
                  field.state.meta.errors.length > 0 ? `${id}-channel-missing` : undefined
                }
                invalid={field.state.meta.errors.length > 0}
                choices={CHANNELS.map((value) => ({ value, label: CHANNEL_TEXT[value] }))}
                value={field.state.value}
                onValueChange={field.handleChange}
              />
              <FormFieldError
                id={`${id}-channel-missing`}
                errors={fieldMessages(field.state.meta.errors)}
              />
            </div>
          )}
        </form.AppField>
        <form.AppField
          name='body'
          validators={{ onSubmit: ({ value }) => (value.trim() === '' ? WRITE_BODY : undefined) }}
        >
          {(field) => (
            <field.TextareaField
              label='내용'
              fieldClassName='gap-1.5'
              labelClassName='text-label text-ink-2'
              maxLength={maxOperatorNoteBodyLength}
              rows={2}
              placeholder='예: 값이 안 뜬다고 하심. 확장 로그인 계정이 다름'
            />
          )}
        </form.AppField>
        {followUpClosed ? null : (
          <form.AppField
            name='followUp'
            validators={{
              onSubmit: ({ value }) =>
                draftFollowUpChoice(value, standing, today, followUpClosed) === null
                  ? CHOOSE_FOLLOW_UP
                  : undefined
            }}
          >
            {(field) => {
              const draft = field.state.value;
              const effectivePick = draftFollowUpPick(draft, standing);
              const missing = field.state.meta.errors.length > 0;
              const askFollowUp = missing || serverAsked;
              return (
                <div className='grid gap-1.5'>
                  <span
                    id={`${id}-follow-up`}
                    className={cn('text-label', askFollowUp ? 'text-destructive' : 'text-ink-2')}
                  >
                    다시 연락할 날
                    {standing.kind === 'due' ? (
                      <span className='ms-2 text-caution tabular-nums'>
                        {dateText(standing.on, today)}{' '}
                        {Temporal.PlainDate.compare(standing.on, today) === 0 ? '오늘' : '지남'}
                      </span>
                    ) : null}
                  </span>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <ChoiceChips
                      labelledBy={`${id}-follow-up`}
                      describedBy={askFollowUp ? `${id}-follow-up-missing` : undefined}
                      invalid={missing}
                      choices={choicesOf(draft.chosen)}
                      value={effectivePick}
                      onValueChange={(next) => {
                        field.handleChange({ ...draft, pick: next });
                        forgetServerAnswer();
                        if (next === 'pick') setCalendarOpen(true);
                      }}
                    />
                    {effectivePick === 'pick' ? (
                      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                        <PopoverTrigger
                          render={
                            <button
                              type='button'
                              aria-label='다시 연락할 날짜 선택'
                              className='pressable grid size-10 place-items-center rounded-control bg-press text-ink-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
                            />
                          }
                        >
                          <Icons.calendar aria-hidden className='size-5' />
                        </PopoverTrigger>
                        <PopoverContent className='w-auto p-0'>
                          <Calendar
                            value={draft.chosen}
                            min={tomorrow}
                            today={today}
                            initialMonth={tomorrow.toPlainYearMonth()}
                            onValueChange={(date) => {
                              field.handleChange({ ...draft, chosen: date });
                              setCalendarOpen(false);
                            }}
                          />
                        </PopoverContent>
                      </Popover>
                    ) : null}
                  </div>
                  {missing ? (
                    <FormFieldError id={`${id}-follow-up-missing`}>
                      {CHOOSE_FOLLOW_UP}
                    </FormFieldError>
                  ) : serverAsked ? (
                    // 서버가 되물은 때는 검증이 막은 제출이 아니라 초점이 어디로도 가지 않는다. 알림으로 한 번 읽힌다.
                    <FieldError id={`${id}-follow-up-missing`}>{CHOOSE_FOLLOW_UP}</FieldError>
                  ) : null}
                </div>
              );
            }}
          </form.AppField>
        )}
        <div className='flex flex-wrap items-center gap-3'>
          <form.Subscribe selector={(state) => state.fieldMeta.followUp?.errors.length ?? 0}>
            {(followUpErrors) => (
              <form.SubmitButton
                size='sm'
                loading={saving}
                aria-describedby={
                  !followUpClosed && (followUpErrors > 0 || serverAsked)
                    ? `${id}-follow-up-missing`
                    : undefined
                }
              >
                저장
              </form.SubmitButton>
            )}
          </form.Subscribe>
          {failed ? (
            <span role='alert' className='text-label text-danger'>
              {SAVE_FAILED}
            </span>
          ) : null}
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
