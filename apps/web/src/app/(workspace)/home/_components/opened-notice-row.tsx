/**
 * @module 책임: 개찰한 공고 한 줄을 그린다. 접으면 학교와 품목(없으면 공고 제목), 결과, 값이 선 자리, 내 값 하나와 낙찰 값만 보이고, 누르면 사업장마다 넣은 값과 eatbid 값, 하한, 공고와
 * 낙찰 업체로 가는 길이 펴진다. 시계와 이번 달 칸이 같은 공고를 같은 모습으로 보인다.
 */
'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

import { formatValuePercent } from '@/shared/lib/number-format';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';

import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { firmNameOf } from '../_utils/firm-name';
import { shownBidOf, type OpenedNotice } from '../_utils/notices';
import { valueTrack } from '../_utils/value-track';
import { OpenedNoticeDetail } from './opened-notice-detail';
import { ResultTag } from './result-tag';
import { SubjectText } from './subject-text';
import { ValueTrackLine } from './value-track';

export function OpenedNoticeRow({
  notice,
  mark
}: {
  readonly notice: OpenedNotice;
  /** 학교 옆의 표지다(새 결과의 점). */
  readonly mark?: ReactNode;
}) {
  // 줄마다 따로 편다. 하나를 펼 때 위의 줄이 접히면 방금 누른 줄이 손 밑에서 밀려 올라간다.
  const [open, setOpen] = useState(false);
  const line = useRef<HTMLLIElement>(null);
  const wasOpen = useRef(false);
  // 판 아래쪽 줄은 편 내용이 판 밖에 선다. 넘친 만큼만 올리고, 다 보이는 줄은 움직이지 않는다. 공고를 보고 뒤로 오면 펴 둔 줄마다 effect가 다시 돌므로
  // 방금 편 때에만 올린다.
  useEffect(() => {
    if (open && !wasOpen.current)
      line.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    wasOpen.current = open;
  }, [open]);
  const { businesses, nameOf } = useHomeBusinesses();
  const ownName = (businessId: string) => (businesses.length === 1 ? '내 값' : nameOf(businessId));
  const track = valueTrack(notice, ownName);
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      render={<li ref={line} />}
      className='@container border-b border-line last:border-0 data-open:bg-surface'
    >
      <CollapsibleTrigger className='grid w-full cursor-pointer gap-1.5 rounded-row px-2.5 py-3 text-left short:py-2.5 hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand'>
        <span className='flex items-center justify-between gap-3'>
          <span className='flex min-w-0 items-center gap-2 text-subhead font-bold tracking-tight'>
            <span className='truncate'>{notice.organization}</span>
            {mark}
            <SubjectText subject={notice.subject} className='flex-1 text-label tracking-normal' />
          </span>
          <ResultTag result={notice.result} />
        </span>
        {track === null ? null : (
          // eatbid 값의 점은 그 숫자가 보이는 편 줄에만 찍는다.
          <ValueTrackLine marks={open ? track : track.filter(({ tone }) => tone !== 'eatbid')} />
        )}
        <span className='flex flex-wrap items-baseline justify-between gap-x-4 text-label font-bold tabular-nums sm:text-control'>
          <OwnValue notice={notice} ownName={ownName} />
          <WinningValue notice={notice} />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <OpenedNoticeDetail notice={notice} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function OwnValue({
  notice,
  ownName
}: {
  readonly notice: OpenedNotice;
  readonly ownName: (businessId: string) => string;
}) {
  const bid = shownBidOf(notice);
  if (bid === null) return null;
  return (
    <span className='text-brand-strong'>
      {ownName(bid.businessId)} {bid.rate === null ? '–' : formatValuePercent(bid.rate)}{' '}
      {notice.bids.length === 1 ? null : (
        // 좁은 판에서는 이 글 때문에 낙찰 값이 줄마다 다른 자리로 밀린다. 몇 곳인지는 줄을 펴면 보인다.
        <span className='ml-1 hidden text-table font-medium whitespace-nowrap text-ink-3 @md:inline'>
          내 사업장 {notice.bids.length}곳
        </span>
      )}
    </span>
  );
}

/** 내가 낙찰받은 공고는 내 값이 곧 낙찰 값이라 되풀이하지 않는다. */
function WinningValue({
  notice: { result, winner, winningRate }
}: {
  readonly notice: OpenedNotice;
}) {
  if (result === 'won' || (winner ?? winningRate) === null) return null;
  return (
    <span className='text-caution'>
      {winner === null ? null : `${firmNameOf(winner.name)} `}
      낙찰 {winningRate === null ? '–' : formatValuePercent(winningRate)}
    </span>
  );
}
