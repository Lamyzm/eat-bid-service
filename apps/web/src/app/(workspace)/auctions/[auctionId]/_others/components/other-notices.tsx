/**
 * @module 책임: 다른 공고로 옮겨 가는 창을 연다. 같은 날 이 학교의 공고가 있고, 개찰 전에는 내 지역의 열린 공고도 고른다. 보일 것이 없으면 단추의 자리만 비워 둔다.
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { HEADER_TRIGGER } from '@/app/(workspace)/auctions/[auctionId]/_utils/header-trigger';
import { useSameDay } from '../hooks/use-same-day';
import { NearList } from './near-list';
import { SameDayList } from './same-day-list';

type Which = 'same' | 'near';

export function OtherNotices() {
  const outcome = useOutcome();
  const { standing } = useStanding();
  const before = outcome.kind === 'ready' ? outcome.value.state === 'not-opened' : null;
  const notices = useSameDay(before);
  const [picked, setPicked] = useState<Which>('same');
  // 지역은 기준 사업장의 것이라 사업장이 없으면 고를 지역도 없다.
  const near = before === true ? standing : null;
  const isEmpty = notices.length === 0 && near === null;
  const which = notices.length === 0 ? 'near' : near === null ? 'same' : picked;
  return (
    <Popover>
      {/* 개찰한 공고는 화면이 선 뒤에야 같은 날 공고를 안다. 그때 단추를 세우면 옆의 `공고 정보`를 민다. 처음부터 세우고 눈과 읽기 도구에서만 감춘다. */}
      <PopoverTrigger appearance='bare' className={cn(HEADER_TRIGGER, isEmpty && 'invisible')}>
        다른 공고
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align='end'
        className={cn(
          'max-h-(--available-height) max-w-[calc(100vw-1.5rem)] p-3',
          near === null ? 'w-105' : 'w-145'
        )}
      >
        <PopoverTitle
          className={cn(
            'px-2 pb-1.5 text-label font-bold text-ink-1',
            notices.length > 0 && near !== null && 'sr-only'
          )}
        >
          {near === null ? '같은 날 이 학교 공고' : '다른 공고'}
        </PopoverTitle>
        {notices.length === 0 || near === null ? null : (
          <BoardSegments
            label='어떤 공고'
            tone='sheet'
            className='mb-3'
            value={which}
            options={[
              { value: 'same', text: `같은 날 이 학교 ${formatCount(notices.length)}` },
              { value: 'near', text: '내 지역' }
            ]}
            onPick={setPicked}
          />
        )}
        {which === 'near' && near !== null ? (
          <NearList key={near.businessId} businessId={near.businessId} />
        ) : (
          <SameDayList notices={notices} />
        )}
      </PopoverContent>
    </Popover>
  );
}
