/** @module 책임: 사업장 칸 하나 — 이름, 값과 그 옆의 말, 다른 추천, 금액 — 와 그 안에서 따로 눌리는 복사 단추를 그린다. 두 단추는 겹치지 않는다. */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { Button } from '@/shared/ui/button';
import { ChangedText } from '@/shared/ui/changed-text';
import { Icons } from '@/shared/ui/icons';

import type { BusinessCell } from '../_utils/business-cells';

/** `Button`의 크기와 배치를 칸으로 되돌린다. 안쪽 여백과 글자는 `business-cells.css`가 정한다. 올린 칸은 테두리만 밝힌다 — 바탕을 밝히면 작은 글자가 흐려진다. */
export const CELL_BUTTON =
  'absolute inset-0 block h-auto w-auto rounded-cta border-tile-line p-0 text-left text-inherit hover:border-tile-sub hover:bg-transparent hover:text-inherit focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-tile-ink aria-pressed:border-tile-ink aria-pressed:bg-tile-ink aria-pressed:text-tile-ground aria-pressed:hover:border-tile-ink aria-pressed:hover:bg-tile-ink aria-pressed:hover:text-tile-ground';

/** 크기와 색은 칸(`--copy-*`)이 정한다. 고른 칸은 희므로 단추의 색이 뒤집힌다. */
const COPY =
  'absolute size-(--copy-size) rounded-chip border-0 p-0 text-(--copy-ink) hover:bg-(--copy-hover) hover:text-(--copy-ink) focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-current data-done:bg-(--copy-ink) data-done:text-(--copy-ground) data-done:hover:bg-(--copy-ink) data-done:hover:text-(--copy-ground)';

export function BusinessButton({
  cell,
  isPicked,
  isCopied,
  onPick,
  onCopy
}: {
  readonly cell: BusinessCell;
  readonly isPicked: boolean;
  readonly isCopied: boolean;
  readonly onPick: (businessId: string) => void;
  readonly onCopy: (digits: string) => void;
}) {
  const { businessId, name, note, suggested, amount, copy } = cell;
  return (
    <div
      data-slot='business-cell'
      data-picked={isPicked || undefined}
      data-copyable={copy === null ? undefined : ''}
    >
      <Button
        variant='ghost'
        interaction='quiet'
        className={CELL_BUTTON}
        aria-pressed={isPicked}
        onClick={() => onPick(businessId)}
      >
        <span data-slot='cell-face' data-tone={note?.tone}>
          <span data-slot='cell-name'>
            <span>{name}</span>
            {suggested === null ? null : (
              <span data-slot='cell-offer'>
                <b>{suggested}</b>
                <span>추천</span>
              </span>
            )}
          </span>
          <span data-slot='cell-value'>
            <CellMain cell={cell} />
            {note?.text == null ? null : (
              <em>
                <ChangedText>{note.text}</ChangedText>
              </em>
            )}
          </span>
          {amount === null ? null : <span data-slot='cell-amount'>{amount}</span>}
        </span>
      </Button>
      {copy === null ? null : (
        <Button
          variant='ghost'
          interaction='quiet'
          data-slot='cell-copy'
          data-done={isCopied || undefined}
          className={COPY}
          aria-label={`${name} 추천 복사`}
          title='추천 복사'
          onClick={() => onCopy(copy.digits)}
        >
          {isCopied ? (
            <Icons.check aria-hidden className='size-4' strokeWidth={2.4} />
          ) : (
            <Icons.copy aria-hidden className='size-4' />
          )}
        </Button>
      )}
    </div>
  );
}

/** 넣지 않은 사업장처럼 옆의 말이 다 말하면 빈 값 표시(`–`)를 두지 않는다. */
function CellMain({ cell: { main, note } }: { readonly cell: BusinessCell }) {
  switch (main.kind) {
    case 'value':
      return (
        <b>
          {/* 넣은 값과 글자색으로 나뉘는 받은 추천은 읽기 도구에 이름을 말한다. */}
          {note?.tone === 'received' ? <span className='sr-only'>추천 </span> : null}
          <ChangedText>{main.text}</ChangedText>
        </b>
      );
    case 'locked':
      return (
        <b data-value-locked>
          {/* 흐린 숫자는 자리 표시일 뿐 어느 값도 아니다. 읽기 도구에는 까닭만 들린다. */}
          <span aria-hidden>88.888</span>
          <span className='sr-only'>{NO_VALUE_WORD['outside-pass']}</span>
        </b>
      );
    case 'none':
      return note === null ? (
        <b>
          <span aria-hidden>–</span>
          <span className='sr-only'>{main.reason}</span>
        </b>
      ) : null;
  }
}
