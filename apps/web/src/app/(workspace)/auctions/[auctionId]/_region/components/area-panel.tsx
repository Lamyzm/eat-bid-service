/** @module 책임: 비교할 지역을 시도와 시군구에서 고르는 판이다. 건수는 나머지 조건을 그대로 둔 채 그 지역으로 바꾸면 남는 낙찰 수다. */
'use client';

import { useState } from 'react';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { NoticeRegion } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { useSidoOptions, useSigunguOptions, type AreaOption } from '../hooks/use-options';
import { areaKey, areaName, type Area, type MarketQuery } from '../utils/condition';
import { OptionRows } from './option-rows';

const LEVELS = [
  { value: 'sido', text: '시도' },
  { value: 'sigungu', text: '시군구' }
] as const;

export function AreaPanel({
  area,
  query,
  onPick
}: {
  readonly area: Area;
  readonly query: MarketQuery;
  readonly onPick: (area: Area) => void;
}) {
  const [level, setLevel] = useState<'sido' | 'sigungu'>(
    area.kind === 'sigungu' ? 'sigungu' : 'sido'
  );
  return (
    <>
      <BoardSegments
        tone='sheet'
        label='지역 단위'
        value={level}
        options={LEVELS}
        onPick={setLevel}
        className='mb-2'
      />
      {level === 'sido' ? (
        <Sidos area={area} query={query} onPick={onPick} />
      ) : area.kind === 'national' ? (
        <p className='rounded-nav bg-panel px-4 py-6 text-center text-label text-ink-2'>
          시도를 먼저 골라 주세요
        </p>
      ) : (
        <Sigungus area={area} sido={area.sido} query={query} onPick={onPick} />
      )}
    </>
  );
}

function Sidos({
  area,
  query,
  onPick
}: {
  readonly area: Area;
  readonly query: MarketQuery;
  readonly onPick: (area: Area) => void;
}) {
  const options = useSidoOptions(query, useAuctionScope().notice);
  // 시군구를 고른 채로 시도 목록을 보면 그 시군구가 든 시도가 고른 줄이다.
  const value = area.kind === 'sigungu' ? ({ kind: 'sido', sido: area.sido } as const) : area;
  return <Areas label='시도' value={value} options={options} onPick={onPick} />;
}

function Sigungus({
  area,
  sido,
  query,
  onPick
}: {
  readonly area: Area;
  readonly sido: NoticeRegion;
  readonly query: MarketQuery;
  readonly onPick: (area: Area) => void;
}) {
  const options = useSigunguOptions(query, sido, useAuctionScope().notice);
  return (
    <Areas
      label='시군구'
      value={area}
      options={options}
      whole={`${sido.name} 전체`}
      onPick={onPick}
    />
  );
}

function Areas({
  label,
  value,
  options,
  whole,
  onPick
}: {
  readonly label: string;
  readonly value: Area;
  readonly options: readonly AreaOption[];
  /** 시군구 목록에서 시도 줄을 부르는 말이다. */
  readonly whole?: string;
  readonly onPick: (area: Area) => void;
}) {
  return (
    <OptionRows
      label={label}
      value={areaKey(value)}
      rows={options.map(({ area, count, own }) => ({
        value: areaKey(area),
        text: area.kind === 'sido' ? (whole ?? areaName(area)) : areaName(area),
        note: own ? '이 학교' : null,
        count
      }))}
      onPick={(key) => {
        const found = options.find(({ area }) => areaKey(area) === key);
        if (found !== undefined) onPick(found.area);
      }}
    />
  );
}
