/**
 * @module 책임: 오늘 수집 새 공고 한 줄 — `학교 · 품목` / 공고지역, 기초금액 / `HH:MM 받음` — 을 그린다. 줄 앞 링크가 공고 상세로 간다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { buildAuctionRoute } from '@/routing/auction';

import type { NoticeRowView } from '../utils/present-today-lists';

export function NewNoticeRow({ row }: { readonly row: NoticeRowView }) {
  return (
    <div className='today-row h-full rounded-row border-b border-line px-3 text-table hover:bg-press'>
      <div className='flex min-w-0 flex-col gap-0.5'>
        {/* 자르는 일은 링크가 한다 — 감싼 문단이 자르면 키보드 초점 고리가 문단 경계에서 잘린다. 잘린 이름은 title이 다 보인다. */}
        <p className='min-w-0'>
          <Link
            href={buildAuctionRoute({ auctionId: row.auctionId })}
            title={row.headTitle}
            className='block truncate font-semibold text-ink-1 hover:underline'
          >
            <RowTitle row={row} />
            {/* 같은 학교·품목의 공고가 여럿이면 링크 이름이 같아진다. 낭독에는 공고 이름을 붙여 가른다. */}
            {row.title === null ? null : <span className='sr-only'> {row.title}</span>}
          </Link>
        </p>
        <p className='truncate text-ink-3'>{row.region}</p>
      </div>
      <div className='flex flex-col items-end gap-0.5 tabular-nums'>
        <span className='font-semibold text-ink-1'>{row.amount}</span>
        <ArrivedTime text={row.arrived} fresh={row.fresh} />
      </div>
    </div>
  );
}

/** `HH:MM 받음`. 마지막 회차에 막 들어온 줄은 파랑 굵은 글로 둔다 — 색만으로 말하지 않게 낭독에는 `새로`를 더한다. */
export function ArrivedTime({ text, fresh }: { readonly text: string; readonly fresh: boolean }) {
  return (
    <span className={cn(fresh ? 'font-semibold text-brand-strong' : 'text-ink-3')}>
      {text}
      {fresh ? <span className='sr-only'>, 새로 들어옴</span> : null}
    </span>
  );
}

/**
 * 줄 머리 글이다. 같은 학교 둘째 줄부터는 `ㄴ 품목`만 보이고 학교 이름은 낭독에만 둔다(core9). 글자 `ㄴ`은 눈에만 둔다 — 낭독기가 자모를
 * 읽지 않게. 접은 품목(`육류 외 1`)은 눈에만 두고 낭독에는 전문(`육류, 가금류`)을 준다 — title은 낭독기마다 읽는 방식이 달라 믿지 않는다.
 * 눈으로 전문을 보는 길은 마우스의 title과 링크가 가는 공고 상세다.
 */
export function RowTitle({
  row
}: {
  readonly row: {
    readonly school: string;
    readonly item: string | null;
    readonly itemFull: string | null;
    readonly sameAsAbove: boolean;
  };
}) {
  const item =
    row.item === null ? null : row.itemFull === null ? (
      row.item
    ) : (
      <>
        <span aria-hidden='true'>{row.item}</span>
        <span className='sr-only'>{row.itemFull}</span>
      </>
    );
  if (!row.sameAsAbove)
    return (
      <>
        {row.school}
        {item === null ? null : <> · {item}</>}
      </>
    );
  return (
    <>
      <span aria-hidden='true' className='text-ink-3'>
        ㄴ{' '}
      </span>
      <span className='sr-only'>{row.school} </span>
      {item ?? '품목 모름'}
    </>
  );
}
