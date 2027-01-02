/** @module 책임: 카드의 아래 자리 — 사업장 줄, 지난 낙찰, 자주 넣는 업체 — 를 창에 맞는 배치로 놓는다. 자리가 모자라면 탭으로 바꿔 보고, 고른 탭은 공고를 바꿔도 남는다. */
'use client';

import { useState, type ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import type { CardMode } from '../utils/card-mode';

interface Tab {
  readonly value: string;
  readonly name: string;
  readonly content: ReactNode;
}

export function CardRecords({
  mode,
  firms,
  lines,
  past,
  bidders,
  isWaiting
}: {
  readonly mode: CardMode;
  readonly firms: number;
  /** 사업장이 한 곳이면 위의 큰 값이 전부라 줄을 두지 않는다. 값을 읽지 못했으면 null이고, 그때는 빈 탭 대신 지난 기록이 선다. */
  readonly lines: ReactNode;
  readonly past: ReactNode;
  readonly bidders: ReactNode;
  /** 앞 공고의 기록이 아직 서 있다. */
  readonly isWaiting: boolean;
}) {
  const [picked, setPicked] = useState('firms');
  const hasLines = firms > 1 && lines !== null;
  const isTabbed = hasLines && mode === 'tabs';
  const records: readonly Tab[] = [
    { value: 'past', name: '지난 낙찰', content: past },
    { value: 'bidders', name: '자주 넣는 업체', content: bidders }
  ];
  if (mode === 'both')
    return (
      <>
        {hasLines ? lines : null}
        <div data-slot='card-both' aria-busy={isWaiting}>
          {records.map(({ value, name, content }) => (
            <section key={value} aria-label={name}>
              <h4>{name}</h4>
              {content}
            </section>
          ))}
        </div>
      </>
    );
  const tabs = isTabbed
    ? [{ value: 'firms', name: `사업장 ${formatCount(firms, '곳')}`, content: lines }, ...records]
    : records;
  const shown = tabs.some(({ value }) => value === picked) ? picked : tabs[0]?.value;
  return (
    <>
      {hasLines && !isTabbed ? lines : null}
      <Tabs
        value={shown}
        onValueChange={(value) => setPicked(String(value))}
        data-slot='card-records'
        data-below={(hasLines && !isTabbed) || undefined}
        className='gap-0'
      >
        <TabsList aria-label='고른 공고' data-slot='card-tabs'>
          {tabs.map(({ value, name }) => (
            <TabsTrigger key={value} value={value}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ value, content }) => (
          <TabsContent key={value} value={value} aria-busy={value !== 'firms' && isWaiting}>
            {content}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
