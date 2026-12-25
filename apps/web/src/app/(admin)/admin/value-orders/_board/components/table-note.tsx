/** @module 책임: 표가 있을 때 숫자를 읽는 법과 평균에서 뺀 건수를, 화면 맨 아래에 센 기간과 계산 버전을 말한다. */
import type {
  OperatorValueOrderBoardV1Response,
  OperatorValueOrderExpectation
} from '@/api/operator';
import type { ValueOrderTab } from '@/app/(admin)/admin/value-orders/_utils/value-order-search';

import { missingText, periodText } from '../utils/present-value-orders';

const READING: Readonly<Record<ValueOrderTab, readonly string[]>> = {
  business: [
    '예상 낙찰은 같은 값을 공고 1,000건에 쓰면 몇 건이 낙찰될지 계산한 숫자예요.',
    '차이가 큰 사업장부터 보여요. 줄을 누르면 그 사업장이 연 공고가 나와요.'
  ],
  notice: [
    '줄을 누르면 사업장마다 받은 값과 순서를 볼 수 있어요. 개찰한 공고에는 실제 하한선이 함께 나와요.'
  ],
  area: [
    '한 공고를 연 사업장이 많을수록 늦은 순서를 받는 곳도 많아져요. 줄을 누르면 그 지역 공고가 나와요.',
    '참가 지역이 여러 곳인 공고는 지역마다 세어서, 지역별 건수를 더하면 전체 공고보다 많을 수 있어요.'
  ]
};

function missingOf(rows: readonly { readonly expectation: OperatorValueOrderExpectation }[]) {
  return rows.reduce((sum, row) => sum + row.expectation.missingCount, 0);
}

/** 표를 읽는 법이다. 누를 줄이 없는 빈 결과와 실패에는 붙이지 않는다. */
export function ReadingNote({
  tab,
  averaged = []
}: {
  readonly tab: ValueOrderTab;
  readonly averaged?: readonly { readonly expectation: OperatorValueOrderExpectation }[];
}) {
  const missing = missingText(missingOf(averaged));
  return (
    <div className='grid w-full gap-0.5 text-table text-ink-3'>
      {READING[tab].map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
      {missing === null ? null : <p>{missing}</p>}
    </div>
  );
}

export function SourceNote({ board }: { readonly board: OperatorValueOrderBoardV1Response }) {
  return (
    <p className='text-table text-ink-3 tabular-nums'>
      {periodText(board.month, board.asOf)}에 처음 나간 값
      {board.ruleVersions.length === 0 ? null : <> · 계산 버전 {board.ruleVersions.join(', ')}</>}
    </p>
  );
}
