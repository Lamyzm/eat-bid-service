/**
 * @module 책임: 연락 기록 저장 폼의 값(연락 방법·내용·다시 연락할 날)과 그 폼을 남기기 요청 하나에 잇는 일 — 요청 번호 갈기, 남긴 뒤
 * 비우기, 서버가 날을 되물은 상태 — 을 소유한다(ADR 0023, #868). 칸 그리기와 빠짐 글은 `note-form.tsx`가 맡는다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useRef } from 'react';

import type { OperatorNoteChannel, OperatorNoteTarget } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import {
  draftFollowUpChoice,
  untouchedFollowUp,
  type FollowUpDraft,
  type FollowUpStanding
} from '../utils/follow-up';
import { useAddNote } from './use-notes';

interface NoteFormOptions {
  readonly target: OperatorNoteTarget;
  readonly followUpClosed: boolean;
  readonly standing: FollowUpStanding;
  readonly today: Temporal.PlainDate;
  /** 기록을 남기고 칸을 비운 뒤 부른다. */
  readonly onAdded: () => void;
}

export function useNoteForm({ target, followUpClosed, standing, today, onAdded }: NoteFormOptions) {
  // 한 번 누른 남기기를 그대로 다시 보내도(느린 망) 한 줄이다. 무엇이든 고치면 다른 기록이므로 새 번호를 쓴다 — 같은 번호로 고친 글을
  // 보내면 서버가 거절한다.
  const requestId = useRef(crypto.randomUUID());
  const add = useAddNote(target, () => {
    requestId.current = crypto.randomUUID();
  });

  const form = useAppForm({
    defaultValues: {
      channel: null as OperatorNoteChannel | null,
      body: '',
      followUp: untouchedFollowUp as FollowUpDraft
    },
    listeners: {
      onChange: () => {
        requestId.current = crypto.randomUUID();
      }
    },
    onSubmit: ({ value, formApi }) => {
      // 칸 검증기가 먼저 막으므로 여기서 빈 값은 오지 않는다. 타입을 좁히려고 한 번 더 본다.
      const choice = draftFollowUpChoice(value.followUp, standing, today, followUpClosed);
      if (value.channel === null || choice === null) return;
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
            if (result.kind !== 'added') return;
            formApi.reset();
            onAdded();
          }
        }
      );
    }
  });

  const serverAsked = add.data?.kind === 'choose-follow-up';
  return {
    form,
    saving: add.isPending,
    /** 서버가 날을 다시 고르라고 돌려보냈다(화면이 가진 판이 낡았다). 날을 고르면 지운다. */
    serverAsked: serverAsked && !followUpClosed,
    // 고르는 사이 다른 탭이 `영업 안 함`을 켜면 서버는 날을 고르라고 거절하고 날 칸은 닫힌다. 닫힌 칸을 가리키지 않고 저장 실패로 알린다.
    failed: add.isError || (followUpClosed && serverAsked),
    forgetServerAnswer: add.reset
  };
}
