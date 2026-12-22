/**
 * @module 책임: 숫자 카드 미리보기 한 장 — 홈 머리(흰 카드 한 장·숫자 셋)와 공고 상세(색조 카드 넷)를 고른 사업장·상태·긴 이름에 맞춰 시안
 * 예시 값으로 그린다. 사업장 고르기를 함께 두어 고른 사업장에 따라 숫자와 사업장별 팁이 바뀌는 것을 본다(#1177).
 */
'use client';

import { MultiBusinessPicker } from '@/entities/business-picker/components/multi-business-picker';
import type { PickerBusiness } from '@/entities/business-picker/utils/present-business-picker';
import { formatCount } from '@/shared/lib/number-format';
import { StatCards, type StatItem, type StatValue } from '@/shared/ui/stat-cards';

import { PreviewEatbidMark } from '@/app/(workspace)/preview/parts/_components/preview-eatbid-mark';
import { PreviewFrame } from '@/app/(workspace)/preview/parts/_components/preview-frame';
import { usePreviewSearch } from '@/app/(workspace)/preview/parts/_hooks/use-preview-search';
import { previewBreakdown } from '@/app/(workspace)/preview/parts/_utils/preview-samples';
import { PREVIEW_PARTS } from '@/app/(workspace)/preview/parts/_utils/preview-parts';
import type {
  PreviewState,
  PreviewTileHeight
} from '@/app/(workspace)/preview/parts/_utils/preview-search';

// 시안 홈 머리의 실제 세 곳 값(오늘 내 개찰 54 · 실제 낙찰 8 · eatbid 14 · 넣은 공고 790)을 사업장마다 나눈 표본이다. 예시 아홉 곳은 0이다.
const TODAY = [30, 14, 10];
const AWARDED = [5, 2, 1];
const EATBID = [8, 4, 2];
const BID = [420, 250, 120];

function valueOf(
  values: readonly number[],
  business: PickerBusiness,
  all: readonly PickerBusiness[]
) {
  return values[all.indexOf(business)] ?? 0;
}

function countValue(state: PreviewState, count: number, unit = '건'): StatValue {
  if (state === 'loading') return { kind: 'loading' };
  return { kind: 'number', value: state === 'empty' ? 0 : count, format: { kind: 'count', unit } };
}

function homeItems(
  state: PreviewState,
  all: readonly PickerBusiness[],
  picked: readonly PickerBusiness[]
): readonly StatItem[] {
  const sum = (values: readonly number[]) =>
    picked.reduce((total, business) => total + valueOf(values, business, all), 0);
  const breakdown = (values: readonly number[]) =>
    picked.length > 1
      ? previewBreakdown(
          picked,
          picked.map((business) => valueOf(values, business, all))
        )
      : undefined;
  return [
    {
      key: 'today',
      label: '오늘 내 개찰',
      value: countValue(state, sum(TODAY)),
      sub: state === 'empty' ? '오늘은 개찰이 없어요' : '개찰 완료 14 · 대기 중 40',
      figure: 'calendar',
      meaning: 'mine',
      breakdown: breakdown(TODAY),
      href: '/results'
    },
    {
      key: 'awarded',
      label: '실제 낙찰 · 8~11월',
      value: countValue(state, sum(AWARDED)),
      sub: `넣은 공고 ${formatCount(sum(BID))}`,
      figure: 'trophy',
      meaning: 'won',
      breakdown: breakdown(AWARDED),
      href: '/results'
    },
    {
      key: 'eatbid',
      label: 'eatbid 값이었다면 낙찰 · 8~11월',
      value: countValue(state, sum(EATBID)),
      sub: '같은 공고에 지금의 eatbid 값을 넣었다면',
      figure: 'sparkles',
      meaning: 'eatbid',
      breakdown: breakdown(EATBID),
      href: '/results'
    }
  ];
}

function detailValue(state: PreviewState, ready: StatValue): StatValue {
  if (state === 'loading') return { kind: 'loading' };
  return state === 'empty' ? { kind: 'none' } : ready;
}

function detailItems(state: PreviewState, long: boolean): readonly StatItem[] {
  return [
    {
      key: 'bidders',
      label: '참여 업체 수',
      value: detailValue(state, {
        kind: 'number',
        value: 67,
        format: { kind: 'count', unit: '곳' }
      }),
      sub: '명단 공개 · 같은 품목 보통 82곳',
      figure: 'busts-in-silhouette',
      meaning: 'others'
    },
    {
      key: 'median',
      // 긴 이름이면 이름표가 두 줄로 꺾여도 옆 카드와 숫자 기준선이 맞는지 본다.
      label: long ? '이 기관 같은 품목 낙찰률 중앙값(지난 1년)' : '이 기관 낙찰률 중앙값',
      value: detailValue(state, {
        kind: 'number',
        value: '89.078',
        format: { kind: 'value-percent' }
      }),
      sub: '같은 품목 지난 12건(기초금액 대비)',
      figure: 'bar-chart',
      meaning: 'others'
    },
    {
      key: 'last',
      label: '직전 낙찰',
      value: detailValue(state, {
        kind: 'name',
        text: long ? '농업회사법인 주식회사 다올푸드 김해유통센터' : '주식회사다올푸드'
      }),
      sub: '10월 26일 · 90.622%',
      figure: 'trophy',
      meaning: 'won'
    },
    {
      key: 'eatbid',
      label: (
        <>
          <PreviewEatbidMark /> eatbid 추천
        </>
      ),
      value: detailValue(state, {
        kind: 'number',
        value: '88.641',
        format: { kind: 'bid-value-percent' }
      }),
      sub: '명단 기준 2등 자리',
      figure: 'sparkles',
      meaning: 'eatbid'
    }
  ];
}

/** 그림 없음을 고르면 칸마다 그림을 뗀다(3D 그림은 고를 수 있다). */
function withFigure(items: readonly StatItem[], figure: boolean): readonly StatItem[] {
  return figure ? items : items.map((item) => ({ ...item, figure: undefined }));
}

// 칸 높이는 놓는 자리가 정한다(`cellClassName`). 최소 높이 136 = min-h-34, 150 = min-h-37.5(spacing 4px 눈금) — 더 긴 카드가 있으면 줄째 늘어난다.
const TILE_HEIGHT: Readonly<Record<PreviewTileHeight, string | undefined>> = {
  '150': 'min-h-37.5',
  '136': 'min-h-34',
  auto: undefined
};

export function StatCardsPreview() {
  const { state, long, figure, tile, businesses, known, pickedBusinesses, pick } =
    usePreviewSearch();
  const failure = state === 'failed' ? { subject: '숫자' } : undefined;
  return (
    <PreviewFrame part={PREVIEW_PARTS[0]}>
      <section aria-label='홈 머리' className='grid gap-3'>
        <div className='flex items-center justify-between gap-4'>
          <h2 className='text-section font-extrabold text-ink-1'>홈 머리 · 흰 카드 한 장</h2>
          <MultiBusinessPicker
            mode='account'
            businesses={businesses}
            value={known}
            onChange={pick}
          />
        </div>
        <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'>
          <p className='self-center text-label text-ink-3'>
            고른 사업장이 둘 이상이면 숫자에 마우스를 올리거나 초점을 두면 사업장별 숫자가 떠요.
          </p>
          <StatCards
            layout='joined'
            items={withFigure(homeItems(state, businesses, pickedBusinesses), figure)}
            failure={failure}
          />
        </div>
      </section>
      <section aria-label='공고 상세' className='grid gap-3'>
        <h2 className='text-section font-extrabold text-ink-1'>
          공고 상세 · 뜻 색조 카드 넷(칸 높이 {tile === 'auto' ? '내용대로' : tile})
        </h2>
        <StatCards
          layout='tiles'
          items={withFigure(detailItems(state, long), figure)}
          failure={failure}
          cellClassName={TILE_HEIGHT[tile]}
        />
      </section>
    </PreviewFrame>
  );
}
