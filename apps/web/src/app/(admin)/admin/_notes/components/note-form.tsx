/**
 * @module 책임: 연락 기록 판 위의 저장 한 줄 — 연락 방법·내용·다시 연락할 날·`저장` — 을 그린다(admin-ia spec §1.3, README §5.3).
 * 폼 값과 남기기 연결은 `useNoteForm`, 다시 연락할 날 칸은 `FollowUpField`가 소유하고, 이 파일은 칸을 잇고 빠짐 글을 정한다(ADR 0023, #868·#872). 잡힌 날이 오늘이거나 지났으면 새 날이나
 * `정하지 않음`(날 비우기)을 골라야 남는다. 고르지 않고 누르면 날 칸 아래에서 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useId } from 'react';

import {
  maxOperatorNoteBodyLength,
  type OperatorNoteChannel,
  type OperatorNoteTarget
} from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { CollapsibleContent } from '@/shared/ui/collapsible';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';

import { useNoteForm } from '../hooks/use-note-form';
import { draftFollowUpChoice, type FollowUpStanding } from '../utils/follow-up';
import { CHOOSE_FOLLOW_UP, followUpMissingId } from '../utils/present-follow-up';
import { CHANNEL_TEXT } from '../utils/present-note';
import { FollowUpField } from './follow-up-field';

const CHANNELS: readonly OperatorNoteChannel[] = ['phone', 'message', 'memo'];
const CHOOSE_CHANNEL = '연락 방법을 선택해 주세요';
const WRITE_BODY = '내용을 적어 주세요';
const BODY_EXAMPLE: Record<OperatorNoteTarget['kind'], string> = {
  customer: '예: 값이 안 뜬다고 하심. 확장 로그인 계정이 다름',
  firm: '예: 다음 주에 다시 전화하기로 함'
};
// 실패 문장은 상태 사전에서 가져온다(apps/web AGENTS 화면 상태). 다시 누르기는 `저장` 단추가 맡는다.
const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

interface NoteFormProps {
  readonly target: OperatorNoteTarget;
  /**
   * 다시 연락할 날 칸을 두지 않는다. `영업 안 함`이 켜진 업체가 그렇다 — 켜면 날이 비고 켜진 동안 서버가 새 날을 받지 않는다. 기록은 날 없이 남는다.
   */
  readonly followUpClosed?: boolean;
  readonly standing: FollowUpStanding;
  readonly today: Temporal.PlainDate;
  /** 판이 저장 줄을 접었다. 접는 일은 판의 `Collapsible`이 한다. */
  readonly folded: boolean;
  readonly onAdded: () => void;
}

export function NoteForm({
  target,
  followUpClosed = false,
  standing,
  today,
  folded,
  onAdded
}: NoteFormProps) {
  const id = useId();
  const { form, saving, serverAsked, failed, forgetServerAnswer } = useNoteForm({
    target,
    followUpClosed,
    standing,
    today,
    onAdded
  });
  const followUpMissing = followUpMissingId(id);

  return (
    <form.AppForm>
      {/* 접어도 지우지 않는다. 쓰던 글이 접었다 펼친 뒤에도 남는다. */}
      <CollapsibleContent keepMounted>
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
                placeholder={BODY_EXAMPLE[target.kind]}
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
              {(field) => (
                <FollowUpField
                  idBase={id}
                  standing={standing}
                  today={today}
                  draft={field.state.value}
                  missing={field.state.meta.errors.length > 0}
                  serverAsked={serverAsked}
                  onDraftChange={field.handleChange}
                  onPicked={forgetServerAnswer}
                />
              )}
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
                      ? followUpMissing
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
      </CollapsibleContent>
      {folded ? (
        <form.Subscribe selector={(state) => state.values.body.trim() !== ''}>
          {(left) =>
            left ? (
              <p className='px-3.5 pb-3 text-label text-ink-2'>저장하지 않은 기록이 있어요</p>
            ) : null
          }
        </form.Subscribe>
      ) : null}
    </form.AppForm>
  );
}
