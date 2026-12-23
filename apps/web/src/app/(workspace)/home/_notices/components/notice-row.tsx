/** @module 책임: 최근 공고 한 줄 — 학교, 기초금액, 지역과 품목, 개찰일 — 을 그린다. */
import { FeedRow } from '@/app/(workspace)/home/_components/feed-row';
import {
  baseAmountText,
  itemText,
  openingDayText,
  regionName,
  type NoticeWire
} from '../utils/present-notices';

export function NoticeRow({
  notice,
  today
}: {
  readonly notice: NoticeWire;
  readonly today: string;
}) {
  return (
    <FeedRow
      auctionId={notice.auctionAttemptId}
      organization={notice.organization?.label ?? null}
      value={baseAmountText(notice)}
      details={[regionName(notice), itemText(notice)]}
      aside={openingDayText(notice, today)}
    />
  );
}
