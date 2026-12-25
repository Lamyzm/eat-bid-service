/**
 * @module 책임: 이 학교에서 내 성적 판 — 사업장 고르기(사업장이 둘 이상일 때), 고른 사업장의 eatbid 값 낙찰과 내 값 낙찰을 분모와 함께,
 * `결과 화면에서 보기` — 를 그린다. 사업장이 하나면 고르기 대신 그 이름 한 줄이다.
 */
'use client';

import Link from 'next/link';

import { BusinessPicker } from '@/entities/business-picker/components/business-picker';
import { buildResultsRoute } from '@/routing/results';
import { formatCount } from '@/shared/lib/number-format';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import type {
  PastView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '@/app/(workspace)/organizations/[organizationId]/_past/hooks/use-past-conditions';
import { filterPast } from '@/app/(workspace)/organizations/[organizationId]/_past/utils/filter-past';
import { enteredCount, presentRecord } from '../utils/present-record';

function Line({
  term,
  number,
  rest,
  eatbid = false
}: {
  readonly term: string;
  readonly number: string;
  readonly rest: string;
  readonly eatbid?: boolean;
}) {
  return (
    <div className='grid gap-0.5 border-t border-line px-1 py-2.5'>
      <dt className='text-table font-semibold text-ink-1'>{term}</dt>
      <dd className='flex flex-wrap items-baseline gap-x-2 text-table text-ink-3 tabular-nums'>
        <b
          className={
            eatbid ? 'text-label font-bold text-brand-strong' : 'text-label font-bold text-ink-1'
          }
        >
          {number}
        </b>
        <span>{rest}</span>
      </dd>
    </div>
  );
}

export function MyRecordPanel({
  view,
  businesses
}: {
  readonly view: PastView;
  readonly businesses: readonly SchoolBusiness[];
}) {
  const { picked, pick } = usePickedBusiness(businesses);
  const { conditions } = usePastConditions(view);
  if (picked === null) return null;
  const rows = filterPast(view, conditions);
  const record = presentRecord(rows, picked.businessId);
  // 줄 오른쪽 글은 사업장마다 한 번 만들어 둔다. 고르기 칸이 줄을 그릴 때 꺼내 쓴다.
  const trailing = new Map(
    businesses.map((business) => [
      business.businessId,
      <span key={business.businessId} className='shrink-0 text-table font-normal text-ink-3'>
        넣은 공고 {formatCount(enteredCount(rows, business.businessId))}
      </span>
    ])
  );
  return (
    <section
      aria-labelledby='school-record-title'
      data-slot='school-record'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel p-panel shadow-panel'
    >
      {/* 오른쪽 열 320에서는 제목과 부제가 한 줄에 다 들지 않는다 — 넘치면 부제가 다음 줄로 내려간다. */}
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5'>
        <h2 id='school-record-title' className='text-label font-bold text-ink-1'>
          이 학교에서 내 성적
        </h2>
        <span className='text-table text-ink-3'>지난 공고와 같은 조건</span>
      </div>
      {businesses.length > 1 ? (
        <BusinessPicker
          options={{
            receiving: businesses.map(({ businessId, name }) => ({ businessId, name })),
            notReceiving: [],
            foldLabel: null
          }}
          value={picked.businessId}
          onChange={pick}
          trailing={(businessId) => trailing.get(businessId) ?? null}
        />
      ) : (
        <p className='flex min-h-row items-center rounded-row bg-surface px-3 text-label font-semibold text-ink-1'>
          {picked.name}
        </p>
      )}
      <dl className='grid'>
        <Line
          term='eatbid 값'
          eatbid
          number={record.valued === 0 ? '–' : `낙찰 ${formatCount(record.eatbidWon)}`}
          rest={
            record.valued === 0
              ? '이 조건에서는 eatbid 값이 나온 공고가 없어요'
              : `eatbid 값이 나온 공고 ${formatCount(record.valued)} 중`
          }
        />
        <Line
          term='내 값'
          number={record.entered === 0 ? '넣은 공고 없음' : `낙찰 ${formatCount(record.won)}`}
          rest={
            record.entered === 0
              ? ''
              : `넣은 공고 ${formatCount(record.entered)} 중 · 하한 위 ${formatCount(record.above)}`
          }
        />
      </dl>
      <Link
        href={buildResultsRoute({ businessIds: [picked.businessId], open: 'model' })}
        className='w-fit text-table font-semibold text-brand-strong hover:underline'
      >
        결과 화면에서 보기
      </Link>
    </section>
  );
}
