/**
 * @module 책임: 연락 기록 판 위의 남기기 한 줄 — 연락 방법·내용·다시 연락할 날·`남기기` — 을 그린다(admin-ia spec §1.3, README §5.3).
 * 잡힌 날이 오늘이거나 지났으면 새 날이나 `다시 연락 끝`을 골라야 남는다. 고르지 않고 누르면 날 칸 아래에서 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useId, useRef, useState } from 'react';

import { maxOperatorNoteBodyLength, type OperatorNoteChannel } from '@/api/operator';
import { Calendar } from '@/shared/ui/calendar';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { Icons } from '@/shared/ui/icons';
import { Label } from '@/shared/ui/label';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Textarea } from '@/shared/ui/textarea';

import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { useAddCustomerNote } from '../hooks/use-customer-notes';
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
const CHOOSE_FOLLOW_UP = '다시 연락할 날을 골라 주세요';
const CHOOSE_CHANNEL = '연락 방법을 골라 주세요';

const PICK_TEXT: Readonly<Record<FollowUpPick, string>> = {
  keep: '그대로',
  plus3: '+3일',
  plus7: '+7일',
  pick: '날 고르기',
  clear: '다시 연락 끝'
};

interface NoteFormProps {
  readonly workspaceId: string;
  readonly standing: FollowUpStanding;
  readonly today: Temporal.PlainDate;
}

export function NoteForm({ workspaceId, standing, today }: NoteFormProps) {
  const id = useId();
  const [channel, setChannel] = useState<OperatorNoteChannel | null>(null);
  const [body, setBody] = useState('');
  // 고르지 않았으면 undefined다 — 그때는 잡힌 날에서 처음 칸을 정한다. 남긴 뒤 날이 바뀌어도 새 날에 맞는 처음 칸이 된다.
  const [pick, setPick] = useState<FollowUpPick | null | undefined>(undefined);
  const [chosen, setChosen] = useState<Temporal.PlainDate | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  const [channelMissing, setChannelMissing] = useState(false);
  // 한 번 누른 남기기를 그대로 다시 보내도(느린 망) 한 줄이다. 무엇이든 고치면 다른 기록이므로 새 번호를 쓴다 — 같은 번호로 고친 글을
  // 보내면 서버가 거절한다.
  const requestId = useRef(crypto.randomUUID());
  const edited = () => {
    requestId.current = crypto.randomUUID();
  };
  const add = useAddCustomerNote(workspaceId, () => {
    requestId.current = crypto.randomUUID();
    setBody('');
    setPick(undefined);
    setChosen(null);
    setMissing(false);
  });

  const effectivePick = pick === undefined ? initialFollowUpPick(standing) : pick;
  const choice = followUpChoice(effectivePick, today, chosen);
  const written = body.trim() !== '';
  const serverAsked = add.data?.kind === 'choose-follow-up';
  const askFollowUp = missing || serverAsked;
  const failed = add.isError;
  const tomorrow = today.add({ days: 1 });

  const choices = followUpPicks(standing).map((value) => {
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
      label: value === 'keep' && standing.kind === 'none' ? '날 안 잡음' : PICK_TEXT[value],
      hint:
        date === undefined || date === null
          ? undefined
          : typeof date === 'string'
            ? date
            : dateText(date, today)
    };
  });

  return (
    <form
      aria-label='연락 기록 남기기'
      className='grid gap-3.5 px-3.5 pb-4'
      onSubmit={(event) => {
        event.preventDefault();
        if (!written || add.isPending) return;
        setChannelMissing(channel === null);
        setMissing(choice === null);
        if (channel === null || choice === null) return;
        add.mutate({ requestId: requestId.current, channel, body: body.trim(), followUp: choice });
      }}
    >
      <div className='grid gap-1.5'>
        <span id={`${id}-channel`} className='text-label text-ink-2'>
          연락 방법
        </span>
        <ChoiceChips
          labelledBy={`${id}-channel`}
          choices={CHANNELS.map((value) => ({ value, label: CHANNEL_TEXT[value] }))}
          value={channel}
          onValueChange={(next) => {
            setChannel(next);
            edited();
            setChannelMissing(false);
          }}
        />
        {channelMissing ? (
          <p role='alert' className='text-label text-danger'>
            {CHOOSE_CHANNEL}
          </p>
        ) : null}
      </div>
      <div className='grid gap-1.5'>
        <Label htmlFor={`${id}-body`} className='text-label text-ink-2'>
          내용
        </Label>
        <Textarea
          id={`${id}-body`}
          value={body}
          maxLength={maxOperatorNoteBodyLength}
          onChange={(event) => {
            setBody(event.target.value);
            edited();
          }}
          rows={2}
          placeholder='예: 값이 안 뜬다고 하심. 확장 로그인 계정이 다름'
        />
      </div>
      <div className='grid gap-1.5'>
        <span id={`${id}-follow-up`} className='text-label text-ink-2'>
          다시 연락할 날
          {standing.kind === 'due' ? (
            <span className='ms-2 text-caution tabular-nums'>
              잡혀 있던 날 {dateText(standing.on, today)}
            </span>
          ) : null}
        </span>
        <div className='flex flex-wrap items-center gap-1.5'>
          <ChoiceChips
            labelledBy={`${id}-follow-up`}
            choices={choices}
            value={effectivePick}
            onValueChange={(next) => {
              setPick(next);
              edited();
              setMissing(false);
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
                    aria-label='다시 연락할 날 고르기'
                    className='pressable grid size-10 place-items-center rounded-control bg-press text-ink-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
                  />
                }
              >
                <Icons.calendar aria-hidden className='size-5' />
              </PopoverTrigger>
              <PopoverContent className='w-auto p-0'>
                <Calendar
                  value={chosen}
                  min={tomorrow}
                  today={today}
                  initialMonth={tomorrow.toPlainYearMonth()}
                  onValueChange={(date) => {
                    setChosen(date);
                    edited();
                    setMissing(false);
                    setCalendarOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
        {askFollowUp ? (
          <p id={`${id}-follow-up-missing`} role='alert' className='text-label text-danger'>
            {CHOOSE_FOLLOW_UP}
          </p>
        ) : null}
      </div>
      <div className='flex flex-wrap items-center gap-3'>
        <LoadingButton
          type='submit'
          size='sm'
          loading={add.isPending}
          disabled={!written}
          aria-describedby={askFollowUp ? `${id}-follow-up-missing` : undefined}
        >
          남기기
        </LoadingButton>
        {failed ? (
          <span role='alert' className='text-label text-danger'>
            남기지 못했어요. 잠시 후 다시 눌러 주세요.
          </span>
        ) : null}
      </div>
    </form>
  );
}
