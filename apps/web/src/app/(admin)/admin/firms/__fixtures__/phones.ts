/** 출처별 전화번호 시험이 함께 쓰는 칸이다. 번호는 모두 지어낸 것이다. */
import type { OperatorFirmPhoneClearedReason, OperatorFirmPhoneEntry } from '@/api/operator';

type Source = OperatorFirmPhoneEntry['source'];
type Saved = Extract<OperatorFirmPhoneEntry, { state: 'saved' }>;

export const savedPhone = (source: Source, over: Partial<Saved> = {}): Saved => ({
  state: 'saved',
  source,
  phoneNumber: '042-000-0001',
  confirmedOn: '2027-01-04',
  chosen: false,
  updatedAt: '2027-01-04T01:00:00Z',
  ...over
});

export const clearedPhone = (
  source: Source,
  reason: OperatorFirmPhoneClearedReason
): OperatorFirmPhoneEntry => ({
  state: 'cleared',
  source,
  reason,
  updatedAt: '2027-01-04T01:00:00Z'
});
