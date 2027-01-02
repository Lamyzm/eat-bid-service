/** @module 책임: 사업장 하나의 공고를 마감 차례로 세운다. 한 줄에 값, 금액, 복사, eaT에서 열기가 있어 공고를 바꿔 가며 이어 넣는다. 복사는 언제나 추천 금액이다. */
'use client';

import { memo } from 'react';

import { useCopy } from '@/entities/own-value/hooks/use-copy';

import { Comma } from '@/app/(workspace)/work/_components/comma';
import { DeadlineGroups } from '@/app/(workspace)/work/_components/deadline-groups';
import {
  CopiedNote,
  FirmValue,
  type FirmCopy
} from '@/app/(workspace)/work/_components/firm-value';
import { MoreNotices } from '@/app/(workspace)/work/_components/more-notices';
import { OpenInEat } from '@/app/(workspace)/work/_components/open-in-eat';
import { copiedIn } from '@/app/(workspace)/work/_utils/firm-line';
import type { NoticeOwn } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { rowFacts } from '@/app/(workspace)/work/_utils/row-facts';
import type { FirmBoard } from '../hooks/use-firm-board';
import { SchoolLink } from './school-link';
import './firm-list.css';

export function FirmList({
  board: { list, days, ownOf },
  businessId
}: {
  readonly board: FirmBoard;
  readonly businessId: string;
}) {
  const { copied, copy } = useCopy();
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
              copied={copiedIn(copied, line.id)}
              onCopy={copy}
            />
          )}
        />
      </div>
      <MoreNotices list={list} />
      <CopiedNote copied={copied} days={days} ownOf={ownOf} businessId={businessId} />
    </>
  );
}

/** 수백 줄이 선다. 복사한 줄과 앞서 복사한 줄만 다시 그린다. */
const FirmListRow = memo(function FirmListRow({
  line,
  own,
  businessId,
  copied,
  onCopy
}: FirmCopy & {
  readonly line: NoticeLine;
  readonly own: NoticeOwn;
  readonly businessId: string;
}) {
  const { brief, rest, floor } = rowFacts(line);
  return (
    <li data-slot='firm-row'>
      <div data-slot='firm-row-name'>
        <SchoolLink auctionId={line.id} school={line.school} businessIds={[businessId]} />
        <p data-comma-line>
          <span>{brief}</span>
          <span>
            <Comma />
            {rest}, {floor}
          </span>
        </p>
      </div>
      <FirmValue
        line={line}
        own={own}
        businessId={businessId}
        floor={floor}
        copied={copied}
        onCopy={onCopy}
      />
      <OpenInEat label={line.school} iconOnly />
    </li>
  );
});
