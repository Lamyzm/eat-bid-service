/**
 * @module 책임: 목록 한 줄의 상호와 사업자번호를 칸 폭이 허락하는 만큼 그리고, 나머지는 `외 N곳`으로 줄 아래에 펼친다(admin-area §7 줄).
 * 몇 곳이 보이는지는 칸의 폭(container query)이 정한다. 화면 폭을 재는 JS를 쓰면 첫 그림과 잰 뒤의 그림이 달라 줄이 흔들린다.
 */
import type { OperatorCustomerListBusiness } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { businessFlagsOf } from '@/app/(admin)/admin/customers/_utils/present-business';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { businessesInView } from '../utils/present-row';

/**
 * 한 곳은 134, 사이 14, `외 N곳`은 62라 N곳을 보이려면 148 × N + 62가 있어야 한다. 단계는 그보다 넓은 첫 container 크기다. 좁은 칸(384
 * 미만)에서는 한 곳을 사업자번호가 들어가는 104로 좁힌다. 그래야 1280 창에서 `외 N곳`까지 표 안에 든다.
 * Tailwind가 class 이름을 글자 그대로 읽으므로 셈으로 만들지 않고 적어 둔다.
 */
const SHOWN_FROM = [
  '',
  'hidden @xs/businesses:grid',
  'hidden @lg/businesses:grid',
  'hidden @2xl/businesses:grid',
  'hidden @4xl/businesses:grid',
  'hidden @5xl/businesses:grid',
  'hidden @6xl/businesses:grid',
  'hidden @7xl/businesses:grid',
  'hidden @min-[88rem]/businesses:grid',
  'hidden @min-[97rem]/businesses:grid',
  'hidden @min-[106rem]/businesses:grid',
  'hidden @min-[115rem]/businesses:grid'
] as const;

/** N곳이 보이는 단계에서만 나오는 `외 …곳`이다. */
const REST_AT = [
  '@xs/businesses:hidden',
  'hidden @xs/businesses:inline @lg/businesses:hidden',
  'hidden @lg/businesses:inline @2xl/businesses:hidden',
  'hidden @2xl/businesses:inline @4xl/businesses:hidden',
  'hidden @4xl/businesses:inline @5xl/businesses:hidden',
  'hidden @5xl/businesses:inline @6xl/businesses:hidden',
  'hidden @6xl/businesses:inline @7xl/businesses:hidden',
  'hidden @7xl/businesses:inline @min-[88rem]/businesses:hidden',
  'hidden @min-[88rem]/businesses:inline @min-[97rem]/businesses:hidden',
  'hidden @min-[97rem]/businesses:inline @min-[106rem]/businesses:hidden',
  'hidden @min-[106rem]/businesses:inline @min-[115rem]/businesses:hidden',
  'hidden @min-[115rem]/businesses:inline'
] as const;

/** 단추 자체도 다 보이는 단계부터는 사라진다. */
const BUTTON_UNTIL = [
  '',
  '@xs/businesses:hidden',
  '@lg/businesses:hidden',
  '@2xl/businesses:hidden',
  '@4xl/businesses:hidden',
  '@5xl/businesses:hidden',
  '@6xl/businesses:hidden',
  '@7xl/businesses:hidden',
  '@min-[88rem]/businesses:hidden',
  '@min-[97rem]/businesses:hidden',
  '@min-[106rem]/businesses:hidden',
  '@min-[115rem]/businesses:hidden'
] as const;

export function BusinessLine({
  business,
  className
}: {
  readonly business: OperatorCustomerListBusiness;
  readonly className?: string;
}) {
  return (
    <span className={cn('grid min-w-0 text-table leading-snug', className)}>
      <span className='truncate text-control font-bold text-ink-1'>
        {business.label ?? '상호 모름'}
      </span>
      <span className='whitespace-nowrap text-ink-3 tabular-nums'>
        {businessNumberText(business.businessNumber)}
      </span>
      {businessFlagsOf(business).map((flag) => (
        <span
          key={flag.kind}
          className={cn(
            'truncate font-semibold',
            flag.kind === 'caution' ? 'text-caution' : 'text-ink-1'
          )}
        >
          {flag.text}
        </span>
      ))}
    </span>
  );
}

interface BusinessCellsProps {
  readonly businesses: readonly OperatorCustomerListBusiness[];
  readonly customerName: string;
  readonly open: boolean;
  /** 펼친 줄의 id다. */
  readonly panelId: string;
  readonly onToggle: () => void;
}

export function BusinessCells({
  businesses,
  customerName,
  open,
  panelId,
  onToggle
}: BusinessCellsProps) {
  const ordered = businessesInView(businesses);
  return (
    <div className='@container/businesses flex items-center gap-2.5 @sm/businesses:gap-3.5'>
      {ordered.slice(0, SHOWN_FROM.length).map((business, index) => (
        <BusinessLine
          key={business.registeredBusinessId}
          business={business}
          className={cn('w-26 shrink-0 @sm/businesses:w-33.5', SHOWN_FROM[index])}
        />
      ))}
      {ordered.length > 1 ? (
        <Button
          type='button'
          variant='link'
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={onToggle}
          className={cn('h-11 px-1.5 text-control', BUTTON_UNTIL[ordered.length - 1])}
        >
          {open ? '접기' : <RestCount total={ordered.length} />}
          <span className='sr-only'> {customerName} 사업장</span>
        </Button>
      ) : null}
    </div>
  );
}

function RestCount({ total }: { readonly total: number }) {
  return REST_AT.map((className, index) =>
    total > index + 1 ? (
      <span key={className} className={className}>
        외 {total - index - 1}곳
      </span>
    ) : null
  );
}

/** 펼친 줄이다. 사업장을 모두 보인다. */
export function BusinessGrid({
  businesses,
  customerName,
  id
}: {
  readonly businesses: readonly OperatorCustomerListBusiness[];
  readonly customerName: string;
  readonly id: string;
}) {
  return (
    <ul
      id={id}
      aria-label={`${customerName} 사업장`}
      className='grid grid-cols-[repeat(auto-fill,minmax(--spacing(47),1fr))] gap-x-4 gap-y-3'
    >
      {businessesInView(businesses).map((business) => (
        <li key={business.registeredBusinessId} className='grid min-w-0'>
          <BusinessLine business={business} />
        </li>
      ))}
    </ul>
  );
}
