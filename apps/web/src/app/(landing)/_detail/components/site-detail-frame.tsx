/**
 * @module 책임: 개찰이 끝난 공고를 eatbid 사이트에서 연 장면 한 장 — 결과 칸(낙찰 업체·낙찰 값·하한선·하한미달), 공고 정보, 사업장
 * 값과 최근 성적, 값이 놓인 자리, 명단 — 을 사이트 공고 상세와 같은 순서로 그린다. 창 폭에 따라 칸이 접히므로 배율로 줄이지 않는다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import { BrowserFrame } from '@/app/(landing)/_components/browser-frame';
import { CLOSED_AUCTION, EXAMPLE_FIRM } from '@/app/(landing)/_utils/landing-example';
import { PlaceChart } from './place-chart';
import { PointBadge } from './point-badge';
import { RosterTable } from './roster-table';

/** 세 표지의 짧은 이름이다. 넓은 창에서는 그림 옆 목록이, 좁은 창에서는 표지 옆 글자가 같은 이름을 보인다. */
export const DETAIL_POINTS = [
  '누가 얼마에 낙찰됐는지',
  '내 값과 eatbid 값이 낙찰 값과 얼마나 달랐는지',
  '참여 업체 명단과 결과'
] as const;

const LABEL = `eatbid 사이트에서 개찰이 끝난 공고를 연 화면 예시. 맨 위에 낙찰 업체 ${CLOSED_AUCTION.winner}, 낙찰 값 ${CLOSED_AUCTION.winningPercent}, 하한선 ${CLOSED_AUCTION.floorLine}, 하한미달 ${CLOSED_AUCTION.belowFloorCount}이 있고, ‘사업장 값’에는 ${EXAMPLE_FIRM}의 eatbid 값 ${CLOSED_AUCTION.ours.percent}와 내 값 ${CLOSED_AUCTION.mine.percent}가, 그 아래 ‘값이 놓인 자리’ 그림과 개찰 순위 명단이 이어져요.`;

function Card({
  className,
  children
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={cn('grid gap-2.5 rounded-control bg-panel p-3.5', className)}>{children}</div>
  );
}

function ResultCell({
  label,
  value,
  tone,
  note
}: {
  readonly label: string;
  readonly value: string;
  readonly tone?: 'brand' | 'danger';
  readonly note?: string;
}) {
  return (
    <div className='rounded-control bg-panel px-3 py-2.5'>
      <dt className='text-ink-2'>{label}</dt>
      <dd
        className={cn(
          'text-body font-extrabold tabular-nums',
          tone === 'brand' && 'text-brand-strong',
          tone === 'danger' && 'text-danger'
        )}
      >
        {value}
      </dd>
      {note === undefined ? null : <dd className='text-ink-2'>{note}</dd>}
    </div>
  );
}

function FirmValue({
  label,
  percent,
  gap,
  ours
}: {
  readonly label: string;
  readonly percent: string;
  readonly gap: string;
  readonly ours: boolean;
}) {
  return (
    <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5'>
      <span className={cn('w-full font-semibold', ours ? 'text-brand-strong' : 'text-ink-2')}>
        {label}
      </span>
      <b
        className={cn(
          'text-title font-extrabold tracking-tight tabular-nums',
          ours && 'text-brand-strong'
        )}
      >
        {percent}
      </b>
      <span className='rounded-full bg-press px-2 font-bold'>하한 위</span>
      <span className='text-ink-2 tabular-nums'>{gap}</span>
    </div>
  );
}

export function SiteDetailFrame() {
  return (
    <BrowserFrame label={LABEL} address='eatbid · 공고 상세 · 화면 예시'>
      <div className='grid gap-2.5 bg-surface p-3 sm:p-4.5'>
        <div>
          <p className='font-semibold text-ink-2'>{CLOSED_AUCTION.organization}</p>
          <p className='text-title font-bold'>{CLOSED_AUCTION.title}</p>
          <p className='font-semibold text-ink-2 tabular-nums'>{CLOSED_AUCTION.phase}</p>
        </div>

        <div className='grid gap-2'>
          <PointBadge n={1} caption={DETAIL_POINTS[0]} />
          <dl className='grid grid-cols-2 gap-2 lg:grid-cols-4'>
            <ResultCell label='낙찰 업체' value={CLOSED_AUCTION.winner} />
            <ResultCell label='낙찰 값' value={CLOSED_AUCTION.winningPercent} tone='brand' />
            <ResultCell label='하한선' value={CLOSED_AUCTION.floorLine} />
            <ResultCell
              label='하한미달'
              value={CLOSED_AUCTION.belowFloorCount}
              tone='danger'
              note={CLOSED_AUCTION.participation}
            />
          </dl>
        </div>

        <dl className='flex flex-wrap gap-x-4.5 gap-y-1 rounded-control bg-panel px-3.5 py-2.5'>
          {CLOSED_AUCTION.facts.map((fact) => (
            <div key={fact.label} className='flex items-baseline gap-1.5'>
              <dt className='text-ink-2'>{fact.label}</dt>
              <dd className='font-bold tabular-nums'>{fact.value}</dd>
            </div>
          ))}
        </dl>

        <Card>
          <p className='flex items-baseline justify-between font-bold'>
            사업장 값<span className='font-semibold text-brand-strong'>성적 보기</span>
          </p>
          <div className='grid gap-x-3.5 gap-y-2 border-t border-line pt-2 sm:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-center'>
            <b>{EXAMPLE_FIRM}</b>
            <FirmValue
              label='eatbid 값'
              percent={CLOSED_AUCTION.ours.percent}
              gap={CLOSED_AUCTION.ours.gap}
              ours
            />
            <FirmValue
              label='내 값'
              percent={CLOSED_AUCTION.mine.percent}
              gap={CLOSED_AUCTION.mine.gap}
              ours={false}
            />
          </div>
          <div className='flex flex-wrap gap-x-4 gap-y-1 rounded-chip bg-surface px-3 py-2'>
            <p className='w-full text-ink-2 sm:w-auto'>{CLOSED_AUCTION.record.window}</p>
            <dl className='flex gap-4'>
              <div className='flex gap-1.5'>
                <dt className='text-brand-strong'>eatbid 값</dt>
                <dd className='font-bold tabular-nums'>{CLOSED_AUCTION.record.ours}</dd>
              </div>
              <div className='flex gap-1.5'>
                <dt className='text-ink-2'>내 값</dt>
                <dd className='font-bold tabular-nums'>{CLOSED_AUCTION.record.mine}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <Card>
          <PointBadge n={2} caption={DETAIL_POINTS[1]} />
          <p className='font-bold'>값이 놓인 자리</p>
          <PlaceChart />
        </Card>

        <Card>
          <PointBadge n={3} caption={DETAIL_POINTS[2]} />
          <p className='font-bold'>
            명단 <span className='ms-1.5 font-medium text-ink-2'>참여 23곳</span>
          </p>
          <RosterTable />
        </Card>
      </div>
    </BrowserFrame>
  );
}
