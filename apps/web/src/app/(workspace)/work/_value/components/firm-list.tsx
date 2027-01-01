/** @module 책임: 사업장 하나의 공고를 마감 차례로 세운다. 한 줄에 값, 금액, 복사, eaT에서 열기가 있어 공고를 바꿔 가며 이어 넣는다. 복사는 언제나 추천 금액이다. */
'use client';

import { memo } from 'react';

import { useCopy } from '@/entities/own-value/hooks/use-copy';
import { ownFace } from '@/entities/own-value/utils/own-value';
import { withoutPercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

import { DeadlineGroups } from '@/app/(workspace)/work/_components/deadline-groups';
import { MoreNotices } from '@/app/(workspace)/work/_components/more-notices';
import { OpenInEat } from '@/app/(workspace)/work/_components/open-in-eat';
import { ValueMark } from '@/app/(workspace)/work/_components/value-mark';
import { unreadText } from '@/app/(workspace)/work/_utils/absent-text';
import { markOf, type NoticeOwn, type OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { rowFacts } from '@/app/(workspace)/work/_utils/row-facts';
import type { FirmBoard } from '../hooks/use-firm-board';
import { moneyText } from '../utils/firm-money';
import { SchoolLink } from './school-link';
import './firm-list.css';

const lineOf = (own: NoticeOwn, businessId: string) =>
  own.kind === 'ready' ? own.lines.find((line) => line.businessId === businessId) : undefined;

export function FirmList({
  board: { list, days, ownOf },
  businessId
}: {
  readonly board: FirmBoard;
  readonly businessId: string;
}) {
  const { copied, copy } = useCopy();
  const done = days
    .flatMap(({ times }) => times.flatMap(({ lines }) => lines))
    .find(({ id }) => id === copied);
  const taken = done === undefined ? undefined : lineOf(ownOf(done.id), businessId);
  const text = taken === undefined ? undefined : ownFace(taken.own, true).copy?.text;
  return (
    <>
      <div data-slot='firm-list'>
        <DeadlineGroups
          groups={days}
          asOf={list.asOf}
          row={(line) => (
            <FirmListRow
              line={line}
              own={ownOf(line.id)}
              businessId={businessId}
              isCopied={copied === line.id}
              onCopy={copy}
            />
          )}
        />
      </div>
      <MoreNotices list={list} />
      <span role='status' className='sr-only'>
        {done === undefined || text === undefined ? '' : `${done.school} 추천 ${text}을 복사했어요`}
      </span>
    </>
  );
}

/** 수백 줄이 선다. 복사한 줄과 앞서 복사한 줄만 다시 그린다. */
const FirmListRow = memo(function FirmListRow({
  line,
  own,
  businessId,
  isCopied,
  onCopy
}: {
  readonly line: NoticeLine;
  readonly own: NoticeOwn;
  readonly businessId: string;
  readonly isCopied: boolean;
  readonly onCopy: (digits: string, key: string) => void;
}) {
  const { brief, rest, floor } = rowFacts(line);
  const ofFirm = lineOf(own, businessId);
  return (
    <li data-slot='firm-row'>
      <div data-slot='firm-row-name'>
        <SchoolLink auctionId={line.id} school={line.school} businessIds={[businessId]} />
        <p>
          <span>{brief},</span>
          <span>
            {rest}, {floor}
          </span>
        </p>
      </div>
      {ofFirm === undefined ? (
        <NoLine own={own} />
      ) : (
        <FirmValue
          line={ofFirm}
          school={line.school}
          floor={floor}
          isCopied={isCopied}
          onCopy={(digits) => onCopy(digits, line.id)}
        />
      )}
      <OpenInEat label={line.school} iconOnly />
    </li>
  );
});

/** 이 사업장의 값을 세울 수 없는 줄이다. 읽는 중이거나, 공고의 값을 통째로 읽지 못했다. */
function NoLine({ own }: { readonly own: NoticeOwn }) {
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
    case 'ready':
      return null;
  }
}

function FirmValue({
  line,
  school,
  floor,
  isCopied,
  onCopy
}: {
  readonly line: OwnLine;
  readonly school: string;
  readonly floor: string;
  readonly isCopied: boolean;
  readonly onCopy: (digits: string) => void;
}) {
  const face = ownFace(line.own, true);
  const { copy, isEntered, main, other } = face;
  return (
    <>
      <p data-slot='firm-row-value' data-mark={markOf(line)}>
        <b>
          <ValueMark face={face} />
        </b>
        {isEntered && main.kind === 'value' ? <em aria-hidden>넣음</em> : null}
        {other === null ? null : <small>추천 {withoutPercent(other.percent)}</small>}
      </p>
      <p data-slot='firm-row-money'>{moneyText(line.own, face, floor)}</p>
      {copy === null ? null : (
        <Button
          variant={isEntered ? 'ghost' : 'neutral'}
          data-slot='firm-row-copy'
          aria-label={`${school} 추천 ${copy.text} 복사`}
          onClick={() => onCopy(copy.digits)}
        >
          {isCopied ? '복사됨' : other === null ? '복사' : '추천 복사'}
        </Button>
      )}
    </>
  );
}
