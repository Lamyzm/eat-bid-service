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
import { noticeFacts } from '../utils/present-facts';
import { schoolOf } from '@/app/(workspace)/work/_utils/present-notices';
import { shownPercents } from '../utils/present-values';
import { CardValueArea } from './card-values';
import { FrequentBidders } from './frequent-bidders';
import { PastWins } from './past-wins';

export function NoticeCard({
  notice,
  value,
  today
}: {
  readonly notice: OpenAuction;
  readonly value: NoticeValueRead;
  readonly today: string;
}) {
  const { nameOf } = useNoticeBusinesses();
  const settled = useSettled(notice);
  const organizationId = settled.organization?.organizationId ?? null;
  const past = (
    <PastWins
      organizationId={organizationId}
      floorRate={settled.floorRate?.value ?? null}
      eatbid={value.kind === 'row' && settled === notice ? shownPercents(value.row) : []}
    />
  );
  const bidders = <FrequentBidders organizationId={organizationId} />;
  return (
    <>
      <p data-slot='card-facts'>
        {noticeFacts(notice, today).map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
      </p>
      <CardValueArea read={value} nameOf={nameOf} />
      {/* 사업장이 여럿이면 값 줄이 길어져 두 기록을 함께 세울 자리가 없다. 한 자리에 번갈아 선다. */}
      <Tabs defaultValue='past' data-slot='card-records'>
        <TabsList aria-label='이 학교 기록'>
          <TabsTrigger value='past'>지난 낙찰값</TabsTrigger>
          <TabsTrigger value='bidders'>자주 넣는 업체</TabsTrigger>
        </TabsList>
        <TabsContent value='past'>{past}</TabsContent>
        <TabsContent value='bidders'>{bidders}</TabsContent>
      </Tabs>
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
