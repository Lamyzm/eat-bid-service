/**
 * @module 책임: 펼친 목록의 공고 아래에 사업장마다의 값을 나란히 그린다. 넣은 사업장은 넣은 값(파랑)이고 추천과 다를 때만 추천을 아래에 작게 둔다. 결과가 나왔으면 그
 * 사업장의 등수가 값 옆에 선다. 넣지 않은 사업장은 추천(초록)이다.
 */
import { formatCount, withoutPercent } from '@/shared/lib/number-format';

import type { BusinessValue, NoticeValues } from '../utils/day-values';
import './value-grid.css';

export function ValueGrid({
  values: { values, unopened },
  nameOf
}: {
  readonly values: Extract<NoticeValues, { kind: 'grid' }>;
  readonly nameOf: (businessId: string) => string;
}) {
  const hasEntered = values.some(({ isEntered }) => isEntered);
  return (
    <ul
      data-few={values.length + (unopened > 0 ? 1 : 0) <= 3 || undefined}
      data-slot='value-grid'
      className='grid gap-x-2 gap-y-1 px-2 py-0.5'
    >
      {values.map((value) => (
        <li key={value.businessId} className='min-w-0'>
          <span className='block truncate text-table text-ink-2' title={nameOf(value.businessId)}>
            {nameOf(value.businessId)}
          </span>
          <GridValue value={value} isTold={hasEntered} />
        </li>
      ))}
      {unopened > 0 ? (
        <li className='col-span-full text-table text-ink-2'>
          나머지 {formatCount(unopened, '곳')}의 값은 공고를 열면 나와요
        </li>
      ) : null}
    </ul>
  );
}

const TAG = 'text-table font-semibold';

function GridValue({
  value: { isEntered, percent, suggested, result },
  isTold
}: {
  readonly value: BusinessValue;
  /** 넣은 값과 추천이 섞여 값마다 무엇인지 적는가다. 추천뿐이면 이름 줄이 한 번 말한다. */
  readonly isTold: boolean;
}) {
  return (
    <>
      <b
        className={`flex flex-wrap items-baseline gap-x-1 text-control leading-snug font-bold whitespace-nowrap tabular-nums ${isEntered ? 'text-brand-strong' : 'text-eatbid'}`}
      >
        {percent === null ? null : withoutPercent(percent)}
        {!isTold || (result !== null && percent !== null) ? null : (
          <span className={TAG}>{isEntered ? '넣음' : '추천'}</span>
        )}
        {result === null ? null : <span className={TAG}>{result}</span>}
      </b>
      {suggested === null ? null : (
        <span className={`block leading-snug text-eatbid tabular-nums ${TAG}`}>
          추천 {withoutPercent(suggested)}
        </span>
      )}
    </>
  );
}

/** 사업장이 하나면 값이 공고 줄의 오른쪽 끝에 선다. */
export function OwnValue({
  value: { isEntered, percent, suggested }
}: {
  readonly value: BusinessValue;
}) {
  if (!isEntered)
    return (
      <span className='flex shrink-0 items-baseline gap-1 text-subhead font-bold whitespace-nowrap text-eatbid tabular-nums'>
        <span className={TAG}>추천</span>
        {percent}
      </span>
    );
  return (
    <>
      {suggested === null ? null : (
        <span className={`shrink-0 whitespace-nowrap text-eatbid tabular-nums ${TAG}`}>
          추천 {suggested}
        </span>
      )}
      <span className='flex shrink-0 items-baseline gap-1 text-label font-semibold whitespace-nowrap text-brand-strong tabular-nums'>
        {percent === null ? null : <b className='text-subhead font-bold'>{percent}</b>}
        넣음
      </span>
    </>
  );
}
