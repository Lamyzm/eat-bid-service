/** 번호 칸 시험이 함께 쓰는 가짜 서버다. 서버처럼 화면이 보던 칸이 지금 칸이 아니면 쓰지 않는다. 지운 칸을 남길지는 `manage-firm-phones.ts`와 같다. */
import type {
  OperatorFirmPhoneEntry,
  OperatorFirmPhoneSourceKind,
  OperatorFirmPhonesWrite,
  SaveOperatorFirmPhoneCommand
} from '@/api/operator';

import { clearedPhone, savedPhone } from './phones';

interface Seen {
  readonly seenUpdatedAt: string | null;
}

export function phoneServer() {
  let stored: readonly OperatorFirmPhoneEntry[] = [];
  let sent: readonly SaveOperatorFirmPhoneCommand[] = [];
  let answer: Promise<void> = Promise.resolve();
  let clock = 0;

  const besides = (kind: OperatorFirmPhoneSourceKind) =>
    stored.filter(({ source }) => source.kind !== kind);

  async function write(
    kind: OperatorFirmPhoneSourceKind,
    { seenUpdatedAt }: Seen,
    next: () => readonly OperatorFirmPhoneEntry[]
  ): Promise<OperatorFirmPhonesWrite> {
    await answer;
    const entry = stored.find(({ source }) => source.kind === kind);
    const seen = seenUpdatedAt === (entry?.updatedAt ?? null);
    if (seen) stored = next();
    return {
      kind: seen ? 'written' : 'changed-meanwhile',
      response: { supplierPartyId: '1', phones: [...stored] }
    };
  }

  return {
    stored: () => stored,
    sent: () => sent,
    reset(phones: readonly OperatorFirmPhoneEntry[]) {
      stored = phones;
      sent = [];
      answer = Promise.resolve();
    },
    /** 다음 답을 이 약속이 끝난 뒤에 준다. 깨지면 저장도 실패한다. */
    answerAfter(promise: Promise<void>) {
      answer = promise;
    },
    commands: {
      saveOperatorFirmPhone: (input: Seen & { readonly command: SaveOperatorFirmPhoneCommand }) => {
        sent = [...sent, input.command];
        const { source, phoneNumber } = input.command;
        return write(source.kind, input, () => {
          const before = stored.find((entry) => entry.source.kind === source.kind);
          const none = !stored.some((entry) => entry.state === 'saved' && entry.chosen);
          clock += 1;
          return [
            ...besides(source.kind),
            savedPhone(source, {
              phoneNumber,
              chosen: none || (before?.state === 'saved' && before.chosen),
              updatedAt: `2027-01-05T01:00:0${clock % 10}Z`
            })
          ];
        });
      },
      removeOperatorFirmPhone: (input: Seen & { readonly source: OperatorFirmPhoneSourceKind }) =>
        write(input.source, input, () =>
          input.source === 'procurement-registry' || input.source === 'food-sales-permit'
            ? [...besides(input.source), clearedPhone({ kind: input.source }, 'removed')]
            : besides(input.source)
        ),
      chooseOperatorFirmPhone: (input: Seen & { readonly source: OperatorFirmPhoneSourceKind }) =>
        write(input.source, input, () =>
          stored.map((entry) =>
            entry.state === 'saved'
              ? { ...entry, chosen: entry.source.kind === input.source }
              : entry
          )
        )
    }
  };
}
