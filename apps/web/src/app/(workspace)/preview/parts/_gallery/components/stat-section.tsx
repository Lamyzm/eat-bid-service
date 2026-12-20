/**
 * @module 책임: 부품 미리보기의 숫자 카드 두 배치(홈 머리 흰 카드 한 장, 공고 상세 색조 카드 넷)를 고른 사업장·상태에 맞춰 시안 예시 값으로 그린다.
 */
'use client';

import type { PickerBusiness } from '@/entities/business-picker/utils/present-business-picker';
import { formatCount } from '@/shared/lib/number-format';
import { PanelHeading } from '@/shared/ui/panel-heading';
import { StatCards, type StatItem, type StatValue } from '@/shared/ui/stat-cards';

import { previewBreakdown } from '../utils/preview-samples';
import type { PreviewState } from '../utils/preview-search';
import { PreviewEatbidMark } from './preview-eatbid-mark';

// 시안 홈 머리의 실제 세 곳 값(오늘 내 개찰 54 · 실제 낙찰 8 · eatbid 14 · 넣은 공고 790)을 사업장마다 나눈 표본이다. 예시 아홉 곳은 0이다.
const TODAY = [30, 14, 10];
const AWARDED = [5, 2, 1];
const EATBID = [8, 4, 2];
const BID = [420, 250, 120];

function sumOf(
  values: readonly number[],
  picked: readonly PickerBusiness[],
  all: readonly PickerBusiness[]
) {
  return picked.reduce((total, business) => total + (values[all.indexOf(business)] ?? 0), 0);
}

function countValue(state: PreviewState, count: number, unit = '건'): StatValue {
  if (state === 'loading') return { kind: 'loading' };
  if (state === 'empty') return { kind: 'number', value: 0, format: { kind: 'count', unit } };
  return { kind: 'number', value: count, format: { kind: 'count', unit } };
}

export function StatSection({
  state,
  businesses,
  picked
}: {
  readonly state: PreviewState;
  readonly businesses: readonly PickerBusiness[];
  readonly picked: readonly PickerBusiness[];
}) {
  const multi = picked.length > 1;
  const breakdown = (values: readonly number[]) =>
    multi
      ? previewBreakdown(
          picked,
          picked.map((business) => values[businesses.indexOf(business)] ?? 0)
        )
      : undefined;
  const today = sumOf(TODAY, picked, businesses);
  const joined: readonly StatItem[] = [
    {
      key: 'today',
      label: '오늘 내 개찰',
      value: countValue(state, today),
      sub: state === 'empty' ? '오늘은 개찰이 없어요' : '개찰 완료 14 · 대기 중 40',
      figure: 'calendar',
      hue: 'blue',
      breakdown: breakdown(TODAY),
      href: '/results'
    },
    {
      key: 'awarded',
      label: '실제 낙찰 · 8~11월',
      value: countValue(state, sumOf(AWARDED, picked, businesses)),
      sub: `넣은 공고 ${formatCount(sumOf(BID, picked, businesses))}`,
      figure: 'trophy',
      hue: 'amber',
      breakdown: breakdown(AWARDED),
      href: '/results'
    },
    {
      key: 'eatbid',
      label: 'eatbid 값이었다면 낙찰 · 8~11월',
      value: countValue(state, sumOf(EATBID, picked, businesses)),
      sub: '같은 공고에 지금의 eatbid 값을 넣었다면',
      figure: 'sparkles',
      hue: 'teal',
      tone: 'eatbid',
      breakdown: breakdown(EATBID),
      href: '/results'
    }
  ];
  const none = state === 'empty';
  const loading = state === 'loading';
  const tiles: readonly StatItem[] = [
    {
      key: 'bidders',
      label: '참여 업체 수',
      value: loading
        ? { kind: 'loading' }
        : none
          ? { kind: 'none' }
          : { kind: 'number', value: 67, format: { kind: 'count', unit: '곳' } },
      sub: '명단 공개 · 같은 품목 보통 82곳',
      figure: 'busts-in-silhouette',
      hue: 'blue'
    },
    {
      key: 'median',
      label: '이 기관 낙찰률 중앙값',
      value: loading
        ? { kind: 'loading' }
        : none
          ? { kind: 'none' }
          : { kind: 'number', value: '89.078', format: { kind: 'value-percent' } },
      sub: '같은 품목 지난 12건(기초금액 대비)',
      figure: 'bar-chart',
      hue: 'violet'
    },
    {
      key: 'last',
      label: '직전 낙찰',
      value: loading
        ? { kind: 'loading' }
        : none
          ? { kind: 'none' }
          : { kind: 'name', text: '주식회사다올푸드' },
      sub: '10월 26일 · 90.622%',
      figure: 'trophy',
      hue: 'amber'
    },
    {
      key: 'eatbid',
      label: (
        <>
          <PreviewEatbidMark /> eatbid 추천
        </>
      ),
      value: loading
        ? { kind: 'loading' }
        : none
          ? { kind: 'none' }
          : { kind: 'number', value: '88.641', format: { kind: 'bid-value-percent' } },
      sub: '명단 기준 2등 자리',
      figure: 'sparkles',
      hue: 'teal'
    }
  ];
  const failure = state === 'failed' ? { subject: '숫자' } : undefined;
  return (
    <>
      <section aria-labelledby='preview-joined' className='grid gap-4'>
        <PanelHeading
          id='preview-joined'
          title='숫자 카드 · 홈 머리'
          note='흰 카드 한 장, 숫자 셋'
        />
        <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'>
          <span />
          <StatCards layout='joined' items={joined} failure={failure} />
        </div>
      </section>
      <section aria-labelledby='preview-tiles' className='grid gap-4'>
        <PanelHeading
          id='preview-tiles'
          title='숫자 카드 · 공고 상세'
          note='색조 카드 넷, 높이 150'
        />
        <StatCards layout='tiles' items={tiles} failure={failure} />
      </section>
    </>
  );
}
