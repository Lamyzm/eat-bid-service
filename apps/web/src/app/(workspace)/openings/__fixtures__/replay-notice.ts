/** 다시 보기 시험의 공고 줄과 내 값이다. 이름은 모두 지은 것이다. */
import { myNotices, type MyNotice } from '../_utils/my-notices';
import { openingNotices, type OpeningNotice } from '../_utils/opening-notice';
import { awarded, myRow, openingDay } from './opening-day';

export const REPLAY_NOTICE: OpeningNotice = openingNotices(openingDay([awarded('10')]))[0]!;

export interface BusinessValue {
  readonly businessId: string;
  readonly rate: string;
  readonly representative?: boolean;
  readonly recommended?: { readonly rate: string; readonly won: string; readonly wins: boolean };
}

const NAMES: Readonly<Record<string, string>> = { 1: '가나푸드', 2: '다라식품', 3: '마바유통' };

export function businessNotice(values: readonly BusinessValue[]): MyNotice {
  const rows = values.map(({ businessId, rate, representative = false, recommended }) =>
    myRow('10', businessId, rate, {
      representative,
      ...(recommended === undefined
        ? {}
        : {
            replay: {
              state: 'value',
              value: {
                rate: { value: recommended.rate, unit: 'percentage-points' },
                amount: { amount: recommended.won, currency: 'KRW' }
              },
              modelId: 'k2',
              won: recommended.wins,
              inSample: false
            }
          })
    })
  );
  return myNotices(rows, [], (id) => NAMES[id] ?? '사업장').get('10')!;
}
