/** @module 책임: 좁은 창의 목록 위에 서는 파란 칸 — 값을 볼 사업장 고르기, 가장 빠른 마감, 마감 전 공고 수, 그 사업장이 넣은 수 — 를 그린다. */
'use client';

import type { ReactNode } from 'react';

import { BusinessPicker } from '@/entities/business-picker/components/business-picker';
import { groupDigits } from '@/shared/lib/number-format';
import { useServerNow } from '@/shared/lib/use-server-now';
import { Skeleton } from '@/shared/ui/skeleton';
import { TimeLeft } from '@/shared/ui/time-left';

import { CellFailure } from '@/app/(workspace)/work/_components/cell-failure';
import { useEnteredEnd } from '@/app/(workspace)/work/_hooks/use-entered';
import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { countedNote, type CountedPart } from '@/app/(workspace)/work/_utils/counted-part';
import type { NoticeRows } from '../hooks/use-notice-rows';
import { presentDeadline } from '../utils/present-deadline';
import { enteredTally, nextClosing, type EnteredTally } from '../utils/present-phone-head';
import { viewedId, type ViewedFirm } from '../utils/viewed-firm';
import './phone-head.css';

/** 공고가 없거나 읽지 못해 적을 수가 없는 자리다. */
const NO_NUMBER = '–';

export function PhoneHead({
  rows: { state, ownOf },
  viewed
}: {
  readonly rows: NoticeRows;
  readonly viewed: ViewedFirm;
}) {
  const entered = useEnteredEnd();
  return (
    <section data-slot='phone-head' data-tile-tone='blue' aria-label='넣을 공고 요약'>
      <FirmTitle viewed={viewed} />
      {state.kind === 'ready' ? (
        <Facts
          list={state.value}
          tally={
            viewed.kind === 'none'
              ? null
              : enteredTally(
                  state.value.notices.map(({ auctionAttemptId }) => ownOf(auctionAttemptId)),
                  {
                    businessId: viewedId(viewed),
                    hasMore: state.value.more !== null,
                    read: entered.kind
                  }
                )
          }
        />
      ) : (
        <BlankFacts isPending={state.kind === 'pending'} hasFirm={viewed.kind !== 'none'} />
      )}
    </section>
  );
}

function FirmTitle({ viewed }: { readonly viewed: ViewedFirm }) {
  switch (viewed.kind) {
    case 'pending':
      return <Skeleton className='my-1.5 h-8 w-40' />;
    case 'failed':
      return <CellFailure subject='사업장' onRetry={viewed.retry} />;
    case 'none':
      return null;
    case 'firm': {
      const { firms, firm, choose } = viewed;
      return firms.length === 1 ? (
        <p data-slot='phone-firm'>{firm.shortName}</p>
      ) : (
        <BusinessPicker
          look='title'
          options={firms.map(({ businessId, shortName }) => ({ businessId, name: shortName }))}
          value={firm.businessId}
          onChange={choose}
        />
      );
    }
  }
}

/** 목록을 읽는 동안이나 못 읽었을 때다. */
function BlankFacts({
  isPending,
  hasFirm
}: {
  readonly isPending: boolean;
  readonly hasFirm: boolean;
}) {
  const blank = isPending ? <Waiting /> : NO_NUMBER;
  return (
    <dl>
      <Fact name='마감까지'>{blank}</Fact>
      <Fact name='마감 전'>{blank}</Fact>
      {hasFirm ? <Fact name='넣음'>{blank}</Fact> : null}
    </dl>
  );
}

function Facts({
  list,
  tally
}: {
  readonly list: NoticeList;
  /** 고른 사업장이 넣은 수다. 등록한 사업장이 없으면 null이고 그 자리도 없다. */
  readonly tally: EnteredTally | null;
}) {
  return (
    <dl>
      <NextDeadline list={list} />
      <Fact name='마감 전'>
        <Count>{list.total}</Count>
      </Fact>
      {tally === null ? null : <Entered tally={tally} />}
    </dl>
  );
}

function NextDeadline({ list: { notices, today, asOf } }: { readonly list: NoticeList }) {
  const now = useServerNow(asOf, 'minute');
  const next = nextClosing(notices, now);
  if (next === null) return <Fact name='마감까지'>{NO_NUMBER}</Fact>;
  const { title, main } = presentDeadline(next, today, now);
  return (
    <Fact name={title} isWord={main.kind === 'word'}>
      {main.kind === 'left' ? <TimeLeft at={main.closesAt} now={now} asOf={asOf} /> : main.text}
    </Fact>
  );
}

function Entered({ tally }: { readonly tally: EnteredTally }) {
  switch (tally.kind) {
    case 'pending':
      return (
        <Fact name='넣음' partial={tally.partial}>
          <Waiting />
        </Fact>
      );
    case 'unknown':
      return <Fact name='넣음'>{NO_NUMBER}</Fact>;
    case 'ready':
      return (
        <Fact name='넣음' partial={tally.partial}>
          <Count>{tally.count}</Count>
        </Fact>
      );
  }
}

function Fact({
  name,
  isWord = false,
  partial = null,
  children
}: {
  readonly name: string;
  /** 숫자가 아니라 `내일`, `1월 4일`이다. */
  readonly isWord?: boolean;
  readonly partial?: CountedPart | null;
  readonly children: ReactNode;
}) {
  return (
    <div>
      <dt>{name}</dt>
      <dd data-word={isWord || undefined}>{children}</dd>
      {partial === null ? null : <dd data-basis>{countedNote(partial)}</dd>}
    </div>
  );
}

const Count = ({ children }: { readonly children: number }) => (
  <>
    {groupDigits(children)}
    <small>건</small>
  </>
);

const Waiting = () => <Skeleton className='my-1 h-7 w-14' />;
