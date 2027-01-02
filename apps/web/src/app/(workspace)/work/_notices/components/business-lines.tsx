/** @module 책임: 카드에서 사업장마다의 값과 금액을 한 줄씩 그리고, 줄을 누르면 그 사업장의 값을 위에 크게 세운다. 줄 끝의 복사는 언제나 추천 금액이다. */
'use client';

import type { CSSProperties } from 'react';

import { LockedPercent } from '@/entities/own-value/components/locked-percent';
import { useCopy } from '@/entities/own-value/hooks/use-copy';
import { ownFace, type OwnFace } from '@/entities/own-value/utils/own-value';
import { withoutPercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { absentText } from '@/app/(workspace)/work/_utils/absent-text';
import { copyName } from '@/app/(workspace)/work/_utils/firm-line';
import { enteredCount, type OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import { lineKey } from '../utils/past-notices';

export function BusinessLines({
  noticeId,
  lines,
  standing,
  biddable,
  isFixed,
  onPick
}: {
  readonly noticeId: string;
  readonly lines: readonly OwnLine[];
  readonly standing: OwnLine | undefined;
  readonly biddable: boolean;
  /** 아래에 지난 기록이 이어 선다. 남는 높이를 나눠 갖지 않고 줄 높이만큼만 선다. */
  readonly isFixed: boolean;
  readonly onPick: (businessId: string) => void;
}) {
  const { copied, copy } = useCopy();
  // 넣은 곳이 하나도 없으면 위의 제목이 한 번만 말한다.
  const isMixed = enteredCount(lines) > 0;
  const isCopied = ({ businessId, own }: OwnLine) => {
    const offer = ownFace(own, biddable).copy;
    return offer !== null && copied === copyName(noticeId, businessId, offer.digits);
  };
  const done = lines.find(isCopied);
  const taken = done === undefined ? null : ownFace(done.own, biddable).copy;
  return (
    <>
      <ul
        data-slot='business-lines'
        data-fixed={isFixed || undefined}
        aria-label='사업장마다의 값'
        style={{ '--lines': lines.length } as CSSProperties}
      >
        {lines.map((line) => {
          const { businessId, name, own } = line;
          const face = ownFace(own, biddable);
          const isDone = line === done;
          return (
            <li key={lineKey(line)}>
              <Button
                variant='ghost'
                interaction='quiet'
                aria-pressed={line === standing}
                onClick={() => {
                  if (businessId !== null) onPick(businessId);
                }}
              >
                <span data-slot='line-name'>{name}</span>
                <LineValue face={face} isMixed={isMixed} isCopied={isDone} />
                <span data-slot='line-amount'>{face.amount}</span>
              </Button>
              {face.copy === null ? null : (
                <Button
                  variant='ghost'
                  data-slot='line-copy'
                  aria-label={`${name} 추천 ${face.copy.text} 복사`}
                  title='추천 복사'
                  onClick={() => {
                    if (face.copy !== null)
                      copy(face.copy.digits, copyName(noticeId, businessId, face.copy.digits));
                  }}
                >
                  {isDone ? (
                    <Icons.check aria-hidden className='size-4' />
                  ) : (
                    <Icons.copy aria-hidden className='size-4' />
                  )}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <span role='status' className='sr-only'>
        {done === undefined || taken === null ? '' : `${done.name} 추천 ${taken.text}을 복사했어요`}
      </span>
    </>
  );
}

function LineValue({
  face: { main, other, isEntered },
  isMixed,
  isCopied
}: {
  readonly face: OwnFace;
  readonly isMixed: boolean;
  /** 옆의 금액은 넣은 금액이다. 방금 복사한 것이 추천 금액임을 그 줄이 말한다. */
  readonly isCopied: boolean;
}) {
  switch (main.kind) {
    case 'absent':
      return main.reason === 'outside-pass' ? (
        <span data-slot='line-value' data-offer>
          <b>
            <LockedPercent spoken={absentText(main.reason)} />
          </b>
        </span>
      ) : (
        <span data-slot='line-word'>{absentText(main.reason)}</span>
      );
    case 'unknown':
    case 'value':
      return (
        <span data-slot='line-value' data-offer={!isEntered || undefined}>
          {other === null ? null : (
            <small>추천 {isCopied ? '복사됨' : withoutPercent(other.percent)}</small>
          )}
          <b>{main.kind === 'unknown' ? '넣음' : withoutPercent(main.percent)}</b>
          {isMixed && main.kind === 'value' ? <em>{isEntered ? '넣음' : '추천'}</em> : null}
        </span>
      );
  }
}
