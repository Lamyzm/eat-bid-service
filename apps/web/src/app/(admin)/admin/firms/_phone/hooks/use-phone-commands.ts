/**
 * @module 책임: 번호 칸에서 번호를 적고, 지우고, 전화에 쓸 번호를 고르는 명령을 업체마다 하나씩 보낸다. 돌아온 칸으로 캐시를 바꾸고, 같은 번호가 실리는 통화 목록과 통화
 * 재료를 다시 읽는다(#1685).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  chooseOperatorFirmPhone,
  operatorQueryKeys,
  removeOperatorFirmPhone,
  saveOperatorFirmPhone,
  type OperatorFirmPhoneEntry,
  type OperatorFirmPhoneSourceKind,
  type OperatorFirmPhonesWrite
} from '@/api/operator';
import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useStillShown } from '@/app/(admin)/admin/firms/_hooks/use-still-shown';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { notifyFailure } from '@/shared/ui/notify';

import type { WrittenSource } from '../utils/phone-source';

const TOAST = 'operator-firm-phone';

interface Seen {
  /** 누를 때 화면에 보이던 그 칸이 바뀐 시각이다. 그사이 바뀌었으면 서버가 쓰지 않는다. */
  readonly seenUpdatedAt: string | null;
}

export type PhoneCommand = Seen &
  (
    | { readonly action: 'save'; readonly source: WrittenSource; readonly phoneNumber: string }
    | {
        readonly action: 'remove' | 'choose';
        readonly source: { readonly kind: OperatorFirmPhoneSourceKind };
      }
  );

const NOT_WRITTEN: Readonly<Record<PhoneCommand['action'], string>> = {
  save: '다른 담당자가 번호를 먼저 바꿔서 저장하지 못했어요',
  remove: '다른 담당자가 번호를 먼저 바꿔서 지우지 못했어요',
  choose: '다른 담당자가 번호를 먼저 바꿔서 고르지 못했어요'
};

/** 누른 칸이 이미 사라졌을 때 업체 이름 뒤에 붙인다. */
const LEFT: Readonly<Record<PhoneCommand['action'], string>> = {
  save: '번호를 저장하지 못했어요',
  remove: '번호를 지우지 못했어요',
  choose: '전화 걸 번호를 고르지 못했어요'
};

function send(supplierPartyId: string, command: PhoneCommand): Promise<OperatorFirmPhonesWrite> {
  const { seenUpdatedAt, source } = command;
  switch (command.action) {
    case 'save':
      return saveOperatorFirmPhone({
        supplierPartyId,
        seenUpdatedAt,
        command: { phoneNumber: command.phoneNumber, source: command.source }
      });
    case 'remove':
      return removeOperatorFirmPhone({ supplierPartyId, seenUpdatedAt, source: source.kind });
    case 'choose':
      return chooseOperatorFirmPhone({ supplierPartyId, seenUpdatedAt, source: source.kind });
  }
}

export interface CommandEvents {
  /** 쓰였고, 바뀐 칸을 보이고 있다. 목록을 다시 읽기 전에 부른다. */
  readonly onWritten: () => void;
  /** 그사이 다른 담당자가 그 칸을 바꿔 쓰지 않았다. 지금 칸들을 받는다. */
  readonly onChanged: (entries: readonly OperatorFirmPhoneEntry[]) => void;
  /** 쓰였든 아니든, 목록까지 다시 읽고 끝났다. */
  readonly onDone: () => void;
}

interface Sent {
  readonly command: PhoneCommand;
  readonly events: CommandEvents;
}

export interface PhoneCommands {
  /** 보내는 중인 명령이다. 없으면 null이다. */
  readonly sending: PhoneCommand | null;
  /** 마지막에 보내지 못한 명령이다. */
  readonly failed: PhoneCommand | null;
  readonly run: (command: PhoneCommand, events: CommandEvents) => void;
}

/** @param firm 누른 칸이 사라진 뒤에 실패하면 이 이름으로 알린다. */
export function usePhoneCommands(firm: {
  readonly supplierPartyId: string;
  readonly name: string;
}): PhoneCommands {
  const { supplierPartyId, name } = firm;
  const client = useQueryClient();
  const refresh = useCallRefresh();
  const isShown = useStillShown();
  const mutation = useSingleMutation({
    mutationFn: ({ command }: Sent) => send(supplierPartyId, command),
    onSuccess: async ({ kind, response }, { command: { action }, events }) => {
      const queryKey = operatorQueryKeys.firmPhones(supplierPartyId);
      // 쓰기 전에 시작한 읽기가 늦게 끝나면 옛 칸이 새 칸을 덮는다.
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, response);
      if (kind === 'written') {
        events.onWritten();
      } else {
        events.onChanged(response.phones);
        notifyFailure(NOT_WRITTEN[action], {
          id: TOAST,
          description: isShown() ? undefined : name
        });
      }
      await refresh(supplierPartyId);
    },
    // 칸이 서 있으면 그 칸에 적는다.
    onError: (_error, { command: { action } }) => {
      if (!isShown()) notifyFailure(`${name} ${LEFT[action]}`, { id: TOAST });
    }
  });
  return {
    sending: mutation.isPending ? mutation.variables.command : null,
    failed: mutation.isError ? mutation.variables.command : null,
    run: (command, events) => mutation.mutate({ command, events }, { onSettled: events.onDone })
  };
}
