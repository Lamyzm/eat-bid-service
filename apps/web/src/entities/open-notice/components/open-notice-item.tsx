/**
 * @module 책임: 지금 열린 공고 한 줄(두 줄 꼴: 학교·품목 | 마감 / 넣을 사업장 | 값 자리)을 그린다. 제목 링크의 덮개가 줄 전체를 공고 상세로
 * 잇는다. 값 자리는 값 칸 entity가 그린 것을 화면이 채운다 — entity끼리 부르지 않는다(09 §9.1 규칙 10).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

export interface OpenNoticeView {
  readonly auctionId: string;
  /** 공고 상세 주소다. entity는 routing을 부르지 않아 화면이 `buildAuctionRoute`로 만들어 넘긴다. */
  readonly href: `/auctions/${string}` | `/auctions/${string}?${string}`;
  readonly school: string;
  readonly item: string | null;
  /** 바로 위 줄과 같은 학교·같은 마감이면 참이고 품목만 보인다(시안 `ㄴ 품목`). */
  readonly sameAsAbove: boolean;
  /** 마감 글 `11.24 (화) 12:00`이다. 같은 학교 둘째 줄은 null이다. */
  readonly closes: string | null;
  /** 둘째 줄 왼쪽 글(넣을 사업장)이다. */
  readonly businesses: string;
}

// 줄 전체가 링크인 까닭: 줄 어디를 눌러도 공고로 간다(09 §9.2 두 줄 목록). 값 자리에는 팁 trigger가 있을 수 있어 링크 속에 두지 않고,
// 제목 링크의 `after:inset-0` 덮개 위로 올린다(링크 속 단추 금지).
export function OpenNoticeItem({
  notice,
  value
}: {
  readonly notice: OpenNoticeView;
  /** 둘째 줄 오른쪽 값 자리다. */
  readonly value: ReactNode;
}) {
  return (
    <li className='relative grid min-h-13 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-line py-1.5 first:border-t-0 hover:[&_a]:underline'>
      <Link
        href={notice.href}
        className='truncate text-table font-semibold text-ink-1 outline-none after:absolute after:inset-0 focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:outline-brand'
      >
        {notice.sameAsAbove ? (
          <>
            <span aria-hidden className='text-ink-3'>
              ㄴ{' '}
            </span>
            <span className='sr-only'>{notice.school} </span>
            {notice.item ?? '품목 모름'}
          </>
        ) : (
          [notice.school, notice.item].filter((part) => part !== null).join(' · ')
        )}
      </Link>
      <span className='text-end text-table font-medium whitespace-nowrap text-ink-1 tabular-nums'>
        {notice.closes === null ? null : (
          <>
            <span className='sr-only'>마감 </span>
            {notice.closes}
          </>
        )}
      </span>
      <span className='truncate text-table text-ink-3'>{notice.businesses}</span>
      <span className='relative z-10 justify-self-end text-table'>{value}</span>
    </li>
  );
}
