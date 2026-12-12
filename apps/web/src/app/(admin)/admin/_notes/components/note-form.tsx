/**
 * @module 책임: 연락 기록 판 위의 저장 한 줄 — 연락 방법·내용·다시 연락할 날·`저장` — 을 그린다(admin-ia spec §1.3, README §5.3).
 * 값과 빠진 칸 오류는 TanStack Form 하나가 소유한다(ADR 0023, #868). 잡힌 날이 오늘이거나 지났으면 새 날이나 `정하지 않음`(날 비우기)을
 * 골라야 남는다. 고르지 않고 누르면 날 칸 아래에서 말한다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId, useRef, useState } from 'react';

import {
  maxOperatorNoteBodyLength,
  type OperatorNoteChannel,
  type OperatorNoteTarget
} from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { FieldError } from '@/shared/ui/field';
import { fieldMessages, useAppForm } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { useAddNote } from '../hooks/use-notes';
import {
  followUpChoice,
  followUpPicks,
  initialFollowUpPick,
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

/**
 * 다시 연락할 날 칩과 `날짜 선택` 달력은 한 질문의 두 손잡이라 한 칸으로 둔다 — 달력에서 날을 고르면 그 칸의 빠짐 글도 함께 지워진다.
 * `pick`이 undefined면 아직 고르지 않았다는 뜻이고 그때는 잡힌 날에서 처음 칸을 정한다. 남긴 뒤 날이 바뀌어도 새 날에 맞는 처음 칸이 된다.
 */
interface FollowUpDraft {
  readonly pick: FollowUpPick | null | undefined;
  readonly chosen: Temporal.PlainDate | null;
}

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
  // 한 번 누른 남기기를 그대로 다시 보내도(느린 망) 한 줄이다. 무엇이든 고치면 다른 기록이므로 새 번호를 쓴다 — 같은 번호로 고친 글을
  // 보내면 서버가 거절한다.
  const requestId = useRef(crypto.randomUUID());

  const effectivePickOf = (draft: FollowUpDraft) =>
    draft.pick === undefined ? initialFollowUpPick(standing) : draft.pick;
  const choiceOf = (draft: FollowUpDraft) =>
    followUpClosed
      ? ({ kind: 'keep' } as const)
      : followUpChoice(effectivePickOf(draft), today, draft.chosen);

  const add = useAddNote(target, () => {
    requestId.current = crypto.randomUUID();
  });

  const form = useAppForm({
    defaultValues: {
      channel: null as OperatorNoteChannel | null,
      body: '',
      followUp: { pick: undefined, chosen: null } as FollowUpDraft
    },
    listeners: {
      onChange: () => {
        requestId.current = crypto.randomUUID();
      }
    },
    onSubmit: ({ value, formApi }) => {
      const choice = choiceOf(value.followUp);
      if (add.isPending || value.channel === null || choice === null) return;
      add.mutate(
        {
          requestId: requestId.current,
          channel: value.channel,
          body: value.body.trim(),
          followUp: choice
        },
        {
          // 남겼을 때만 비운다. 연락 방법도 비운다 — 다음 기록이 앞 방법을 모르게 물려받지 않게, 늘 고르게 한다.
          onSuccess: (result) => {
            if (result.kind === 'added') formApi.reset();
          }
        }
      );
    }
  });

  const serverAsked = add.data?.kind === 'choose-follow-up';
  // 고르는 사이 다른 탭이 `영업 안 함`을 켜면 서버는 날을 고르라고 거절하고 날 칸은 닫힌다. 닫힌 칸을 가리키지 않고 저장 실패로 알린다.
  const failed = add.isError || (followUpClosed && serverAsked);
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
      {/* 이 폼은 빠진 칸을 칸 아래 글로만 말하고 초점은 단추에 둔다(옮기기 전 동작 유지). */}
      <form.FormFrame
        focusInvalid={false}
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
                choices={CHANNELS.map((value) => ({ value, label: CHANNEL_TEXT[value] }))}
                value={field.state.value}
                onValueChange={field.handleChange}
              />
              <FieldError errors={fieldMessages(field.state.meta.errors)} />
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
              onSubmit: ({ value }) => (choiceOf(value) === null ? CHOOSE_FOLLOW_UP : undefined)
            }}
          >
            {(field) => {
              const draft = field.state.value;
              const effectivePick = effectivePickOf(draft);
              const askFollowUp = field.state.meta.errors.length > 0 || serverAsked;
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
                      choices={choicesOf(draft.chosen)}
                      value={effectivePick}
                      onValueChange={(next) => {
                        field.handleChange({ ...draft, pick: next });
                        add.reset();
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
                  {askFollowUp ? (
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
                loading={add.isPending}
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
