/** @module 책임: 방금 나온 결과 한 줄 — 학교, 낙찰률, 개찰 시각·지역·참여 업체 수, 낙찰 업체 — 을 그린다. */
import { FeedRow } from '@/app/(workspace)/home/_components/feed-row';
import { FirmName } from '@/app/(workspace)/home/_components/firm-name';
import { awardedText, resultDetails, type ResultWire } from '../utils/present-results';

export function ResultRow({
  result,
  today
}: {
  readonly result: ResultWire;
  readonly today: string;
}) {
  const { auctionAttemptId, organization, winner } = result;
  return (
    <FeedRow
      auctionId={auctionAttemptId}
      organization={organization?.label ?? null}
      value={awardedText(result)}
      details={resultDetails(result, today)}
      aside={
        winner === null ? (
          <span>낙찰 업체 모름</span>
        ) : (
          <span className='text-caution'>
            <FirmName supplierPartyId={winner.supplierPartyId} name={winner.label} />
          </span>
        )
      }
    />
  );
}
