/**
 * @module 책임: 펼친 내용이 늦거나 받지 못했을 때, 이름이 길 때의 칸 표본을 그린다. 받지 못한 칸은 `다시 시도`를 누르면 받아진다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import type { ReactNode } from 'react';

import { requestBudget } from '@/shared/lib/time-policy';
import { BoardTile, type TileTone } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileCaption, TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BarRow } from '@/app/(workspace)/preview/parts/expand-board/_components/bar-row';

const SLOW: ElapsedMilliseconds = requestBudget.serverRead;

const loadSample = () => import('./sample-full');

const PlainFull = lazyFull(loadSample);
const SlowFull = lazyFull(async () => {
  await new Promise((resolve) => setTimeout(resolve, SLOW));
  return loadSample();
});

let connected = false;
const FailedFull = lazyFull(async () => {
  if (!connected) throw new Error('미리 보기: 펼친 내용을 받지 못했을 때');
  return loadSample();
});

export function PlainTile({
  id,
  title,
  tone,
  children
}: {
  readonly id: string;
  readonly title: string;
  readonly tone: TileTone;
  readonly children: ReactNode;
}) {
  return (
    <BoardTile id={id} title={title} tone={tone} onIntent={PlainFull.preload} full={<PlainFull />}>
      {children}
    </BoardTile>
  );
}

export function SlowFullTile() {
  return (
    <BoardTile id='slow-full' title='늦게 펼쳐지는 칸' tone='sky' full={<SlowFull />}>
      <TileNumber unit='건'>12</TileNumber>
      <TileCaption>펼치면 3초 뒤에 내용이 옵니다</TileCaption>
    </BoardTile>
  );
}

export function FailedFullTile() {
  return (
    <BoardTile
      id='failed-full'
      title='펼친 내용을 받지 못한 칸'
      tone='grey'
      onRetry={() => {
        connected = true;
      }}
      full={<FailedFull />}
    >
      <TileNumber unit='건'>12</TileNumber>
      <TileCaption>다시 시도하면 받아집니다</TileCaption>
    </BoardTile>
  );
}

const LONG_NAMES = [
  '농업회사법인 주식회사 푸른들녘친환경급식유통센터',
  '주식회사 대한민국신선농수산물종합유통',
  '경상남도 김해시 학교급식지원센터 협력 업체'
] as const;

export function LongNameTile() {
  return (
    <BoardTile
      id='long-name'
      title='농업회사법인 주식회사 푸른들녘친환경급식유통센터 최근 한 달 낙찰'
      tone='amber'
      onIntent={PlainFull.preload}
      full={<PlainFull />}
    >
      <TileNumber size='name'>{LONG_NAMES[0]}</TileNumber>
      <TileCaption>학교 이름과 업체 이름이 모두 길어 설명이 두 줄로 넘어가는 경우</TileCaption>
      <TileFigure>
        <TileList>
          {LONG_NAMES.map((name, index) => (
            <BarRow
              key={name}
              label={name}
              value={`${1234 - index * 200}건`}
              ratio={1 - index * 0.2}
            />
          ))}
        </TileList>
      </TileFigure>
    </BoardTile>
  );
}
