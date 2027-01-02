/** @module 책임: 메신저가 링크를 미리 보일 때 쓰는 제목과 설명을 기록에서 짓는다(ADR 0163). */
import type { FirmRecordV1Response } from '@eatbid/contracts/api/v1/firm-records';

import { formatCount } from '@/shared/lib/number-format';

import { recordPeriodName } from './period-words';
import { recordName } from './record-name';

export function recordShareText({ firm, record }: FirmRecordV1Response): {
  readonly absoluteTitle: string;
  readonly description: string;
} {
  const name = recordName(firm);
  const source = 'eaT 개찰 결과로 만들었어요.';
  if (record.status === 'no-notice')
    return { absoluteTitle: `${name} 투찰 기록`, description: source };
  const { bidCount, awardedCount } = record.totals;
  return {
    absoluteTitle: `${name} ${recordPeriodName(record.period)} 투찰 기록`,
    description: `넣은 공고 ${formatCount(bidCount)}, 낙찰 ${formatCount(awardedCount)}. ${source}`
  };
}
