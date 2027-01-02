/** @module 책임: 번호 칸 하나에서 적기, 저장, 지우기, 고르기를 명령으로 바꾸고, 저장하지 못했을 때 적던 번호와 먼저 저장된 번호를 함께 보이게 한다(#1685). */
'use client';

import { useReplacementFocus } from '@/app/(admin)/admin/firms/_hooks/use-replacement-focus';
import { useAppForm } from '@/shared/ui/form';

import { phoneNumberOf } from '../utils/phone-number';
import { updatedAtOf, type PhoneCell } from '../utils/present-phones';
import type { CommandEvents, PhoneCommands } from './use-phone-commands';
import type { PhoneDrafts } from './use-phone-drafts';

export function usePhoneCell(cell: PhoneCell, commands: PhoneCommands, drafts: PhoneDrafts) {
  const { standing, writable, source } = cell;
  const saved = standing.kind === 'saved' ? standing : null;
  const draft = drafts.of(source.kind);
  const writing = writable !== null && (draft !== null || saved === null);
  const { replacement, expectChange, forgetChange } = useReplacementFocus(
    `${writing ? 'writing' : 'shown'}:${standing.kind}:${saved?.chosen ?? false}`
  );
  const { seenUpdatedAt } = draft ?? cell;
  const form = useAppForm({
    defaultValues: { number: saved?.phoneNumber ?? '' },
    listeners: { onChange: () => drafts.start(source.kind, cell.seenUpdatedAt) },
    onSubmit: ({ value }) => {
      // 칸 검증기와 같은 판정이다. 검증기가 먼저 막으므로 여기서 null은 오지 않는다.
      const phoneNumber = phoneNumberOf(value.number);
      if (phoneNumber === null || writable === null) return;
      expectChange();
      commands.run({ action: 'save', source: writable, phoneNumber, seenUpdatedAt }, events);
    }
  });
  /** 적던 글을 버리고 지금 칸의 번호로 돌아간다. */
  const stop = () => {
    form.reset();
    drafts.stop(source.kind);
  };
  const events: CommandEvents = {
    onWritten: stop,
    // 적던 글은 그대로 둔다. 먼저 저장된 번호를 보고 다시 누르면 그때 덮어쓴다.
    onChanged: (entries) => drafts.look(source.kind, updatedAtOf(entries, source.kind)),
    onDone: forgetChange
  };
  const sendOwn = (action: 'remove' | 'choose') => {
    expectChange();
    commands.run({ action, source, seenUpdatedAt }, events);
  };
  const actionOf = (command: PhoneCommands['sending']) =>
    command?.source.kind === source.kind ? command.action : null;
  return {
    form,
    writing,
    saved,
    /** 적는 사이 다른 담당자가 이 칸에 저장한 번호다. */
    theirs:
      draft === null || draft.from === cell.seenUpdatedAt ? null : (saved?.phoneNumber ?? null),
    /** 누른 단추가 사라진 뒤 초점을 받을 것에 다는 ref다. */
    replacement,
    sending: actionOf(commands.sending),
    failed: actionOf(commands.failed),
    /** 다른 칸의 명령까지, 보내는 동안에는 이 칸도 보내지 않는다. */
    blocked: commands.sending !== null,
    edit: () => {
      expectChange();
      drafts.start(source.kind, cell.seenUpdatedAt);
    },
    cancel: stop,
    /** 적던 글을 모두 지우고 떠난 빈 칸은 적기 전과 같다. */
    leave: () => {
      if (saved === null && form.state.values.number.trim() === '') drafts.stop(source.kind);
    },
    remove: () => sendOwn('remove'),
    choose: () => sendOwn('choose')
  };
}

export type PhoneCellControl = ReturnType<typeof usePhoneCell>;
