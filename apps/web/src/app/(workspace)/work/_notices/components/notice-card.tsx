/** @module 책임: 고른 공고의 카드 — 학교, 공고의 사실, 사업장마다의 값, 이 학교의 지난 기록, eaT로 가는 단추 — 를 조립한다. 넓은 창의 옆 카드와 휴대폰의 아래 판이 함께 쓴다. */
'use client';

import type { OpenAuction } from '@/api/auctions';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { useNoticeBusinesses } from '@/app/(workspace)/work/_hooks/use-businesses';
import type { NoticeValueRead } from '../hooks/use-notice-values';
import { useSettled } from '../hooks/use-school-record';
import { useTallWindow } from '../hooks/use-tall-window';
import { enteredNames, noticeFacts } from '../utils/present-facts';
import { schoolOf } from '@/app/(workspace)/work/_utils/present-notices';
import { shownPercents } from '../utils/present-values';
import { CardValueArea } from './card-values';
import { FrequentBidders } from './frequent-bidders';
import { PastWins } from './past-wins';

export function NoticeCard({
  notice,
  value,
  enteredBy,
  today
}: {
  readonly notice: OpenAuction;
  readonly value: NoticeValueRead;
  /** 이 공고를 넣은 것이 확인된 사업장이다. */
  readonly enteredBy: readonly string[];
  readonly today: string;
}) {
  const { nameOf } = useNoticeBusinesses();
  const tall = useTallWindow();
  const settled = useSettled(notice);
  const waiting = settled.auctionAttemptId !== notice.auctionAttemptId;
  const organizationId = settled.organization?.organizationId ?? null;
  const past = (
    <PastWins
      organizationId={organizationId}
      floorRate={settled.floorRate?.value ?? null}
      eatbid={value.kind === 'row' && !waiting ? shownPercents(value.row) : []}
    />
  );
  const bidders = <FrequentBidders organizationId={organizationId} />;
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 안에 누를 것이 없는 자료도 키보드로 내려 볼 수 있어야 한다. */}
      <div data-slot='card-body' role='group' aria-label='공고 정보' tabIndex={0}>
        <p data-slot='card-facts'>
          {noticeFacts(notice, today).map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </p>
        <CardValueArea
          read={value}
          nameOf={nameOf}
          auctionId={notice.auctionAttemptId}
          school={schoolOf(notice)}
        />
        {/* 높은 창에는 두 기록이 함께 선다. 낮은 창에서는 값 줄 아래에 자리가 없어 한 자리에 번갈아 선다. */}
        <Tabs
          defaultValue='past'
          data-slot='card-records'
          aria-busy={waiting}
          className='transition-opacity aria-busy:opacity-60'
        >
          <TabsList aria-label='이 학교 기록'>
            <TabsTrigger value='past'>지난 낙찰값</TabsTrigger>
            <TabsTrigger value='bidders'>자주 넣는 업체</TabsTrigger>
          </TabsList>
          {tall ? (
            <>
              {past}
              {bidders}
            </>
          ) : (
            <>
              <TabsContent value='past'>{past}</TabsContent>
              <TabsContent value='bidders'>{bidders}</TabsContent>
            </>
          )}
        </Tabs>
      </div>
      {/* 늦게 와도 위의 값과 기록이 밀리지 않도록 단추 바로 위에 둔다. */}
      {enteredBy.length === 0 ? null : (
        <p data-slot='card-entered'>
          <b>넣은 사업장</b> {enteredNames(enteredBy.map(nameOf))}
        </p>
      )}
      <a
        href={EAT_SITE_URL}
        target='_blank'
        rel='noopener noreferrer'
        data-slot='card-eat'
        aria-label={`eaT에서 열기, 첫 화면이 새 창으로 열림 (${schoolOf(notice)})`}
        className={cn(buttonVariants({ size: 'cta' }))}
      >
        eaT에서 열기
      </a>
    </>
  );
}
