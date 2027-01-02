/** @module 책임: 공고 한 줄에서 사업장 하나의 값, 금액, 복사를 그린다. 복사는 언제나 추천 금액이다. 사업장별 목록과 좁은 창의 첫 화면이 함께 쓴다. */
import type { ReactNode } from 'react';

import { ownFace } from '@/entities/own-value/utils/own-value';
import { withoutPercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { unreadText } from '../_utils/absent-text';
import { copiedIn, copyName, lineOf, moneyText } from '../_utils/firm-line';
import type { DayGroup } from '../_utils/group-notices';
import { markOf, type NoticeOwn, type OwnLine } from '../_utils/notice-own';
import type { NoticeLine } from '../_utils/present-notices';
import { ValueMark } from './value-mark';
import './firm-value.css';

export interface FirmCopy {
  /** 방금 복사한 것의 이름(`copyName`)이다. */
  readonly copied: string | null;
  readonly onCopy: (digits: string, name: string) => void;
}

export function FirmValue({
  line,
  own,
  businessId,
  floor,
  copied,
  onCopy
}: FirmCopy & {
  readonly line: Pick<NoticeLine, 'id' | 'school'>;
  readonly own: NoticeOwn;
  /** 사업장을 등록하지 않은 계정은 null이다. */
  readonly businessId: string | null;
  /** `하한율 88%`다. 값이 없는 까닭이 하한율이면 금액 자리에 선다. */
  readonly floor: string;
}): ReactNode {
  switch (own.kind) {
    case 'waiting':
      return (
        <div data-slot='firm-row-value'>
          <Skeleton className='ml-auto h-5 w-16' />
        </div>
      );
    case 'gone':
    case 'failed':
      return (
        <p data-slot='firm-row-value' data-mark='none'>
          {unreadText(own.kind)}
        </p>
      );
    case 'ready': {
      const ofFirm = lineOf(own, businessId);
      return ofFirm === undefined ? null : (
        <Value ofFirm={ofFirm} line={line} floor={floor} copied={copied} onCopy={onCopy} />
      );
    }
  }
}

function Value({
  ofFirm,
  line: { id, school },
  floor,
  copied,
  onCopy
}: FirmCopy & {
  readonly ofFirm: OwnLine;
  readonly line: Pick<NoticeLine, 'id' | 'school'>;
  readonly floor: string;
}) {
  const face = ownFace(ofFirm.own, true);
  const { copy, isEntered, main, other } = face;
  const name = copy === null ? null : copyName(id, ofFirm.businessId, copy.digits);
  const isLocked = main.kind === 'absent' && main.reason === 'outside-pass';
  return (
    <>
      <p data-slot='firm-row-value' data-mark={markOf(ofFirm)}>
        <b>
          <ValueMark face={face} />
        </b>
        {isEntered && main.kind === 'value' ? <em aria-hidden>넣음</em> : null}
        {other === null ? null : <small>추천 {withoutPercent(other.percent)}</small>}
      </p>
      <p data-slot='firm-row-money' data-locked={isLocked || undefined}>
        {moneyText(ofFirm.own, face, floor)}
      </p>
      {copy === null || name === null ? null : (
        <Button
          variant={isEntered ? 'ghost' : 'neutral'}
          data-slot='firm-row-copy'
          aria-label={`${school} 추천 ${copy.text} 복사`}
          onClick={() => onCopy(copy.digits, name)}
        >
          {copyWord(copied === name, other !== null)}
        </Button>
      )}
    </>
  );
}

/** 옆의 금액이 넣은 금액이면 무엇을 복사하는지 말한다. */
function copyWord(isCopied: boolean, isBesideEntered: boolean): string {
  if (isCopied) return '복사됨';
  return isBesideEntered ? '추천 복사' : '복사';
}

/** 어느 공고의 얼마를 복사했는지 읽기 도구에 알린다. 복사한 뒤 다른 금액이 섰으면 말하지 않는다. */
export function CopiedNote({
  copied,
  days,
  ownOf,
  businessId
}: {
  readonly copied: FirmCopy['copied'];
  readonly days: readonly DayGroup[];
  readonly ownOf: (noticeId: string) => NoticeOwn;
  readonly businessId: string | null;
}) {
  return (
    <span role='status' className='sr-only'>
      {copied === null ? '' : copiedText(copied, { days, ownOf, businessId })}
    </span>
  );
}

function copiedText(
  copied: string,
  { days, ownOf, businessId }: Omit<Parameters<typeof CopiedNote>[0], 'copied'>
): string {
  const line = days
    .flatMap(({ times }) => times.flatMap(({ lines }) => lines))
    .find(({ id }) => copiedIn(copied, id) !== null);
  const own = line === undefined ? undefined : ownOf(line.id);
  const ofFirm = own?.kind === 'ready' ? lineOf(own, businessId) : undefined;
  const copy = ofFirm === undefined ? null : ownFace(ofFirm.own, true).copy;
  return line === undefined ||
    copy === null ||
    copyName(line.id, businessId, copy.digits) !== copied
    ? ''
    : `${line.school} 추천 ${copy.text}을 복사했어요`;
}
