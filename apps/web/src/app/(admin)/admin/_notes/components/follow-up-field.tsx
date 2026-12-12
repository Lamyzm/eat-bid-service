/**
 * @module 책임: 저장 줄의 `다시 연락할 날` 칸 — 머리(오늘이거나 지난 날), 날 칩, `날짜 선택` 달력, 빠짐 글 — 을 그리고 달력의 열림만 스스로
 * 갖는다(admin-ia spec §1.3). 폼 값과 검증은 `note-form.tsx`가 넘기며, 이 칸은 고른 값을 돌려줄 뿐이다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { FieldError } from '@/shared/ui/field';
import { FormFieldError } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { draftFollowUpPick, type FollowUpDraft, type FollowUpStanding } from '../utils/follow-up';
import {
  CHOOSE_FOLLOW_UP,
  dueDateText,
  followUpChoiceTexts,
  followUpMissingId
} from '../utils/present-follow-up';

interface FollowUpFieldProps {
  /** 머리·빠짐 글 id의 앞머리다. 저장 단추도 같은 빠짐 글 id를 설명으로 가리킨다. */
  readonly idBase: string;
  readonly standing: FollowUpStanding;
  readonly today: Temporal.PlainDate;
  readonly draft: FollowUpDraft;
  /** 검증이 막은 제출이다. 초점이 칸으로 오므로 빠짐 글을 알림으로 또 읽히지 않는다. */
  readonly missing: boolean;
  /** 서버가 날을 다시 고르라고 돌려보냈다. 초점이 어디로도 가지 않으므로 빠짐 글을 알림으로 읽힌다. */
  readonly serverAsked: boolean;
  readonly onDraftChange: (draft: FollowUpDraft) => void;
  /** 칩을 새로 골랐다. 서버가 되물은 답을 잊는다. */
  readonly onPicked: () => void;
}

export function FollowUpField({
  idBase,
  standing,
  today,
  draft,
  missing,
  serverAsked,
  onDraftChange,
  onPicked
}: FollowUpFieldProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const headId = `${idBase}-follow-up`;
  const missingId = followUpMissingId(idBase);
  const effectivePick = draftFollowUpPick(draft, standing);
  const ask = missing || serverAsked;
  const tomorrow = today.add({ days: 1 });

  return (
    <div className='grid gap-1.5'>
      <span id={headId} className={cn('text-label', ask ? 'text-destructive' : 'text-ink-2')}>
        다시 연락할 날
        {standing.kind === 'due' ? (
          <span className='ms-2 text-caution tabular-nums'>{dueDateText(standing.on, today)}</span>
        ) : null}
      </span>
      <div className='flex flex-wrap items-center gap-1.5'>
        <ChoiceChips
          labelledBy={headId}
          describedBy={ask ? missingId : undefined}
          invalid={missing}
          choices={followUpChoiceTexts(standing, today, draft.chosen)}
          value={effectivePick}
          onValueChange={(next) => {
            onDraftChange({ ...draft, pick: next });
            onPicked();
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
                  onDraftChange({ ...draft, chosen: date });
                  setCalendarOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        ) : null}
      </div>
      <FollowUpMissing id={missingId} missing={missing} serverAsked={serverAsked} />
    </div>
  );
}

function FollowUpMissing({
  id,
  missing,
  serverAsked
}: {
  readonly id: string;
  readonly missing: boolean;
  readonly serverAsked: boolean;
}) {
  if (missing) return <FormFieldError id={id}>{CHOOSE_FOLLOW_UP}</FormFieldError>;
  // 서버가 되물은 때는 검증이 막은 제출이 아니라 초점이 어디로도 가지 않는다. 알림으로 한 번 읽힌다.
  if (serverAsked) return <FieldError id={id}>{CHOOSE_FOLLOW_UP}</FieldError>;
  return null;
}
