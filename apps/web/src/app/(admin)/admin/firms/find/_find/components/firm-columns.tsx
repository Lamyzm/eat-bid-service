/** @module 책임: 전체 표의 열마다 머리글, 칸의 글, 맞춤을 정한다. 열의 이름이 곧 주소의 순서 이름이다(#1676). */
import { createColumnHelper } from '@tanstack/react-table';

import {
  belowFloorShare,
  recommendablePercent
} from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import type { FirmSortKey } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { cn } from '@/shared/lib/cn';
import { dateText } from '@/shared/lib/kst-text';
import { formatEokWon, groupDigits } from '@/shared/lib/number-format';

import type { FirmRow } from '../utils/firm-rows';
import { FirmLink } from './firm-list';
import { PickButton } from './firm-picks';

const column = createColumnHelper<FirmRow>();

/** 모르는 수는 빈칸 대신 줄 하나로 적는다. 0과 헷갈리지 않게 한다. */
const UNKNOWN = '–';
/** 순서 화살표는 칸 사이에 띄운다. 자리를 차지하면 머리글의 오른쪽 끝이 아래 숫자와 어긋난다. */
const NUMBER = {
  headClassName:
    'text-end align-bottom leading-tight [&>button]:relative [&>button]:text-end [&>button>svg]:absolute [&>button>svg]:start-full [&>button>svg]:-ms-1',
  cellClassName: 'text-end tabular-nums'
};
const TEXT = {
  headClassName: 'text-start align-bottom leading-tight',
  cellClassName: 'text-start'
};

function TwoLines({ first, second }: { readonly first: string; readonly second: string }) {
  return (
    <span>
      <span className='block'>{first} </span>
      <span className='block'>{second}</span>
    </span>
  );
}

/**
 * 순서가 둘로 갈리는 열은 큰 수부터, 이름은 가나다부터 세운다. 표 부품은 값을 꺼내는 함수가 있는 열만 머리글을 누르게 하므로 `display` 열을 쓰지 않는다.
 */
function numberColumn(
  id: FirmSortKey,
  header: readonly [string, string],
  text: (row: FirmRow) => string,
  { head = '', cell = '' }: { readonly head?: string; readonly cell?: string } = {}
) {
  return column.accessor(text, {
    id,
    sortDescFirst: true,
    header: () => <TwoLines first={header[0]} second={header[1]} />,
    meta: {
      headClassName: `${NUMBER.headClassName} ${head}`,
      cellClassName: `${NUMBER.cellClassName} ${cell}`
    }
  });
}

function contactColumn(
  id: FirmSortKey,
  header: readonly [string, string],
  day: (row: FirmRow) => string | null
) {
  return column.accessor((row) => dayText(day(row)), {
    id,
    // 연락할 날은 빠른 날부터, 연락한 날은 최근 날부터 본다.
    sortDescFirst: id === 'last-contact',
    header: () => <TwoLines first={header[0]} second={header[1]} />,
    meta: { ...TEXT, cellClassName: `${TEXT.cellClassName} tabular-nums` }
  });
}

const dayText = (day: string | null) => (day === null ? UNKNOWN : dateText(day));

export function firmColumns({
  periodName,
  showPlace,
  showContact,
  showRecommendable
}: {
  readonly periodName: string;
  /** 한 곳만 볼 때는 머리에 적힌 이름이 줄마다 되풀이된다. */
  readonly showPlace: boolean;
  readonly showContact: boolean;
  /** 추천이 나오는 공고를 아직 세지 않았으면 모든 줄이 빈 열이 된다. */
  readonly showRecommendable: boolean;
}) {
  return [
    column.accessor('name', {
      id: 'name',
      sortDescFirst: false,
      header: '상호',
      cell: ({ row: { original } }) => (
        // 짧은 상호는 한 줄로 두고, 이 폭을 넘는 상호만 줄을 바꾼다.
        <div
          className={cn(
            'w-max max-w-51 whitespace-normal @max-2xl/panel:max-w-44',
            showPlace && '@max-7xl/panel:max-w-44'
          )}
        >
          <FirmLink id={original.firm.supplierPartyId} name={original.name} />
        </div>
      ),
      meta: {
        headClassName: `${TEXT.headClassName} sticky start-0 z-2 bg-surface ps-5`,
        cellClassName: 'sticky start-0 z-1 bg-panel ps-5 group-hover/firm:bg-surface'
      }
    }),
    ...(showPlace
      ? [
          column.accessor('placeText', {
            id: 'place',
            sortDescFirst: false,
            header: '지역·품목',
            // 노트북 폭에서는 지역과 품목 사이에서 두 줄로 접어 맨 끝의 담기 단추까지 한 화면에 둔다.
            cell: ({ row: { original } }) => (
              <div className='@max-7xl/panel:w-max @max-7xl/panel:max-w-28 @max-7xl/panel:break-keep @max-7xl/panel:whitespace-normal'>
                {original.areaText} <span className='whitespace-nowrap'>{original.itemText}</span>
              </div>
            ),
            meta: TEXT
          })
        ]
      : []),
    ...(showContact
      ? [
          contactColumn(
            'last-contact',
            ['마지막', '연락'],
            ({ contact }) => contact?.lastOn ?? null
          ),
          contactColumn(
            'next-contact',
            ['다시', '연락할 날'],
            ({ contact }) => contact?.nextOn ?? null
          )
        ]
      : []),
    numberColumn('bids', [periodName, '투찰'], ({ firm }) => groupDigits(firm.bidCount)),
    numberColumn('awarded', [periodName, '낙찰'], ({ firm }) => groupDigits(firm.awardedCount), {
      cell: 'font-bold'
    }),
    numberColumn('average', ['참여 업체', '평균'], ({ firm }) =>
      groupDigits(firm.averageAwardCount)
    ),
    column.accessor(({ percent }) => (percent === null ? UNKNOWN : `${groupDigits(percent)}%`), {
      id: 'share',
      // 이 화면은 평균보다 적은 업체를 찾는 곳이라 작은 수부터 세운다.
      sortDescFirst: false,
      header: () => <TwoLines first='평균' second='대비' />,
      meta: NUMBER
    }),
    numberColumn('next', ['바로', '다음 순위'], ({ firm }) => groupDigits(firm.nextRankCount)),
    numberColumn('below', ['하한', '미달'], ({ firm }) => {
      const share = belowFloorShare(firm);
      return share === null ? UNKNOWN : `${groupDigits(Math.round(share * 100))}%`;
    }),
    ...(showRecommendable
      ? [
          numberColumn('recommendable', ['추천이 나오는', '공고 비율'], ({ firm }) => {
            const percent = recommendablePercent(firm);
            return percent === null ? UNKNOWN : `${percent}%`;
          })
        ]
      : []),
    numberColumn('amount', ['낙찰', '금액'], ({ firm }) =>
      firm.awardedAmount === null ? UNKNOWN : formatEokWon(firm.awardedAmount.amount)
    ),
    numberColumn('last', ['마지막', '투찰'], ({ firm }) => firm.lastOpenedOn),
    column.display({
      id: 'pick',
      header: '전화할 곳',
      cell: ({ row: { original } }) => <PickButton row={original} className='w-20' />,
      meta: {
        headClassName: 'pe-4 text-center align-bottom leading-tight',
        cellClassName: 'w-24 py-1 pe-4'
      }
    })
  ];
}
