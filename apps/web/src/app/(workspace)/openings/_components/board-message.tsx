/** @module 책임: 하루를 그리지 못할 때 그림 자리에 세울 문장 — 불러오는 중, 불러오지 못함, 공고 없음 — 과 다음에 누를 단추를 고른다. */
import { customerStateCopy } from '@eatbid/state-words';

import { stateActionLabel } from '@/shared/lib/state-action';

import type { DayBodyRead } from '../_hooks/use-day-body';
import type { DayMessage } from '../_utils/day-message';
import { DarkButton } from './dark-button';
import { StageMessage } from './stage-message';

export interface MessageButton {
  readonly label: string;
  readonly onClick: () => void;
}

/** 그릴 공고가 없는 날의 문장과 다음에 누를 단추다. */
export type EmptyMessage = DayMessage & { readonly button: MessageButton | null };

export function BoardMessage({
  read,
  empty
}: {
  readonly read: DayBodyRead;
  readonly empty: EmptyMessage | null;
}) {
  switch (read.kind) {
    case 'pending':
      return <StageMessage text={customerStateCopy('loading').title} />;
    case 'failed':
      return <ReadFailedMessage retry={read.retry} />;
    case 'ready':
      return empty === null ? null : (
        <StageMessage
          text={empty.text}
          action={
            empty.button === null ? null : (
              <DarkButton onClick={empty.button.onClick}>{empty.button.label}</DarkButton>
            )
          }
        />
      );
  }
}

export function ReadFailedMessage({ retry }: { readonly retry: () => void }) {
  return (
    <StageMessage
      role='alert'
      text={customerStateCopy('block.read-failed', { subject: '개찰 결과' }).title}
      action={
        <DarkButton onClick={retry}>{stateActionLabel('block.read-failed', 'retry')}</DarkButton>
      }
    />
  );
}
