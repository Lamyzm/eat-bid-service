/**
 * @module 책임: 번호 칸에 없는 곳에서 찾은 번호를 적는 폼을 여닫고, 적은 번호를 저장할 명령으로 바꾼다. 폼을 연 사이 다른 담당자가 같은 곳의 번호를 저장했으면 알리지 않고
 * 덮어쓰지 않는다(#1685).
 */
'use client';

import { useState } from 'react';

import type { OperatorFirmPhoneEntry } from '@/api/operator';
import { useReplacementFocus } from '@/app/(admin)/admin/firms/_hooks/use-replacement-focus';

import { freeSourcesOf, updatedAtOf } from '../utils/present-phones';
import type { OtherPhone } from './use-other-phone-form';
import type { PhoneCommand, PhoneCommands } from './use-phone-commands';

interface Opened {
  /** 열 때 고를 수 있던 곳이다. 고른 곳에 다른 담당자가 번호를 저장해도 고른 것이 사라지지 않는다. */
  readonly sources: ReturnType<typeof freeSourcesOf>;
  /** 마지막으로 본 칸들이다. */
  readonly seen: readonly OperatorFirmPhoneEntry[];
}

/** @param entries 지금 칸들이다. 아직 읽지 못했으면 null이다. */
export function useOtherPhone(
  entries: readonly OperatorFirmPhoneEntry[] | null,
  commands: PhoneCommands
) {
  const [opened, setOpened] = useState<Opened | null>(null);
  /** 이 폼이 마지막에 보낸 명령이다. 번호 칸도 같은 길로 보내므로, 남의 실패를 제 것으로 알리지 않게 가린다. */
  const [sent, setSent] = useState<PhoneCommand | null>(null);
  const { replacement, expectChange, forgetChange } = useReplacementFocus(String(opened !== null));
  const free = entries === null ? [] : freeSourcesOf(entries);
  return {
    /** 폼이 고르게 할 곳이다. 닫혀 있으면 null이다. */
    sources: opened?.sources ?? null,
    /** 닫혀 있는데 더 적을 곳이 없으면 여는 단추도 없다. */
    canToggle: opened !== null || free.length > 0,
    replacement,
    saving: sent !== null && commands.sending === sent,
    failed: sent !== null && commands.failed === sent,
    toggle: () => {
      expectChange();
      setSent(null);
      setOpened(opened !== null || entries === null ? null : { sources: free, seen: entries });
    },
    save: ({ phoneNumber, source }: OtherPhone) => {
      if (opened === null) return;
      expectChange();
      const seenUpdatedAt = updatedAtOf(opened.seen, source.kind);
      const command: PhoneCommand = { action: 'save', source, phoneNumber, seenUpdatedAt };
      setSent(command);
      commands.run(command, {
        onWritten: () => setOpened(null),
        // 적던 글은 그대로 둔다. 위에 새로 선 칸의 번호를 보고 다시 누르면 그때 덮어쓴다.
        onChanged: (seen) => setOpened((now) => (now === null ? null : { ...now, seen })),
        onDone: forgetChange
      });
    }
  };
}
