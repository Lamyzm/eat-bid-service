/**
 * @module 책임: 담은 업체 한 곳의 이름, 낙찰, 연락 상태, 맡은 사람을 한 줄에 그린다. 줄 어디를 눌러도 위 칸에 그 업체가 펼쳐지고, 맡기·빼기·옮기기 단추만 따로
 * 눌린다(#1689).
 */
import { comparesToAverage } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { Holder } from '../utils/call-standing';
import type { CallFirm } from '../utils/present-call-list';
import type { Direction } from '../utils/reorder';

/** 머리글과 줄이 함께 쓰는 열이다. 중간 폭에서는 다음 순위와 연락 열이 빠지고, 좁으면 이름, 낙찰, 맡은 사람이 위에서 아래로 선다. 아주 넓으면 이름 뒤만 비지 않게
 * 모든 열이 함께 넓어진다. */
export const CALL_LINE =
  'grid items-center gap-x-3 px-3 grid-cols-[1.75rem_minmax(0,1fr)_auto] @2xl/calls:grid-cols-[2rem_minmax(0,1fr)_10.5rem_8rem_5.75rem] @4xl/calls:grid-cols-[2rem_minmax(0,1fr)_10.5rem_4.5rem_9rem_8rem_5.75rem] @7xl/calls:grid-cols-[2rem_minmax(0,1.8fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)_5.75rem]';

export interface CallRowActions {
  readonly ordering: boolean;
  readonly canMove: (id: string, direction: Direction) => boolean;
  readonly onMove: (id: string, direction: Direction) => void;
  readonly onPick: (id: string) => void;
  readonly onHold: (id: string) => void;
  /** 맡는 중인 업체들이다. */
  readonly holding: ReadonlySet<string>;
  readonly onRemove: (id: string) => void;
  /** 빼는 중인 업체들이다. */
  readonly removing: ReadonlySet<string>;
}

interface CallRowProps extends CallRowActions {
  readonly firm: CallFirm;
  /** 목록에서 몇 번째인지다. */
  readonly at: number;
  readonly picked: boolean;
  /** 지역·품목이 묶음 머리에 적혀 있어 줄에는 번호를 적는다. */
  readonly grouped: boolean;
}

export function CallRow({ firm, at, picked, grouped, ...actions }: CallRowProps) {
  const phone = firm.firm.phone?.phoneNumber ?? null;
  const { listed } = firm.firm;
  return (
    <li
      data-firm={firm.id}
      className={cn(
        CALL_LINE,
        'relative min-h-16 rounded-panel py-1.5 @max-2xl/calls:gap-y-1.5 @max-2xl/calls:py-2.5',
        // 묶음의 바탕이 4px 안쪽에서 시작하므로 그만큼 덜 들인다. 머리글과 열이 한 줄에 선다.
        grouped && 'px-2',
        picked ? 'bg-brand-weak' : 'hover:bg-press'
      )}
    >
      <span className='text-body font-extrabold text-ink-2 tabular-nums @max-2xl/calls:self-start'>
        {at}
      </span>
      <div className='min-w-0 @max-2xl/calls:col-span-2'>
        <Button
          variant='ghost'
          data-pick
          title={firm.name}
          aria-current={picked ? 'true' : undefined}
          onClick={() => actions.onPick(firm.id)}
          className='static block h-auto w-full min-w-0 truncate rounded-focus p-0 text-start text-body font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:ring-0 focus-visible:after:rounded-panel focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
        >
          {firm.name}
        </Button>
        <p className='truncate text-control text-ink-2 tabular-nums'>
          {grouped
            ? (phone ?? '번호 없음')
            : phone === null
              ? `${firm.placeText} · 번호 없음`
              : firm.placeText}
        </p>
        {firm.contact.tone === 'none' ? null : (
          <Contact firm={firm} className='@4xl/calls:hidden' />
        )}
      </div>
      {listed === null ? (
        <p className='text-control text-ink-2 @max-2xl/calls:col-span-2 @max-2xl/calls:col-start-2'>
          <span className='@2xl/calls:sr-only'>낙찰 </span>–
        </p>
      ) : (
        <div className='text-control tabular-nums @max-2xl/calls:col-span-2 @max-2xl/calls:col-start-2 @max-2xl/calls:flex @max-2xl/calls:items-baseline @max-2xl/calls:gap-2'>
          <p className='font-bold'>
            <span className='@2xl/calls:sr-only'>낙찰 </span>
            {groupDigits(listed.awardedCount)}건
          </p>
          <p
            className={cn(
              'text-label text-ink-2',
              // 높은 투찰 때문에 적어 보일 뿐인 업체는 위 칸에서도 막대로 견주지 않는다.
              !comparesToAverage(listed) && 'text-ink-3'
            )}
          >
            참여 업체 평균 {groupDigits(listed.averageAwardCount)}
          </p>
        </div>
      )}
      <p className='text-control tabular-nums @max-4xl/calls:hidden'>
        <span className='sr-only'>바로 다음 순위 </span>
        {listed === null ? '–' : `${groupDigits(listed.nextRankCount)}건`}
      </p>
      <Contact firm={firm} className='@max-4xl/calls:hidden' />
      <div className='min-w-0 @max-2xl/calls:col-start-2'>
        <HolderCell
          holder={firm.holder}
          name={firm.name}
          holding={actions.holding.has(firm.id)}
          onHold={() => actions.onHold(firm.id)}
        />
      </div>
      <div className='relative z-1 justify-self-end'>
        {actions.ordering ? (
          <MoveButtons firm={firm} {...actions} />
        ) : (
          <LoadingButton
            variant='ghost'
            size='sm'
            className='-me-2 h-11 text-control font-semibold text-ink-2'
            loading={actions.removing.has(firm.id)}
            onClick={() => actions.onRemove(firm.id)}
          >
            빼기
            <span className='sr-only'> {firm.name}</span>
          </LoadingButton>
        )}
      </div>
    </li>
  );
}

function Contact({ firm, className }: { readonly firm: CallFirm; readonly className: string }) {
  const { tone, text } = firm.contact;
  return (
    <p
      className={cn(
        'text-control break-keep',
        tone === 'due' ? 'font-bold text-caution' : tone === 'none' ? 'text-ink-2' : 'text-ink-1',
        className
      )}
    >
      {text}
    </p>
  );
}

function HolderCell({
  holder,
  name,
  holding,
  onHold
}: {
  readonly holder: Holder;
  readonly name: string;
  readonly holding: boolean;
  readonly onHold: () => void;
}) {
  switch (holder.kind) {
    case 'closed':
      return null;
    case 'open':
      return (
        <LoadingButton
          variant='outline'
          size='sm'
          className='z-1 h-11 border-line bg-panel text-control hover:bg-surface'
          loading={holding}
          onClick={onHold}
        >
          내가 맡기
          <span className='sr-only'> {name}</span>
        </LoadingButton>
      );
    case 'on-call':
      return <HolderTag mine={holder.mine} text={`${holder.name} 통화 중`} />;
    case 'held':
      return (
        <div className='@max-2xl/calls:flex @max-2xl/calls:items-center @max-2xl/calls:gap-2'>
          <HolderTag mine={holder.mine} text={holder.name} />
          <p className='text-label whitespace-nowrap text-ink-2 tabular-nums'>{holder.through}</p>
        </div>
      );
  }
}

function HolderTag({ mine, text }: { readonly mine: boolean; readonly text: string }) {
  return (
    <p
      title={text}
      className={cn(
        'w-fit max-w-full truncate rounded-chip px-2 text-control font-bold',
        mine ? 'bg-brand-weak-2 text-brand-strong' : 'bg-press text-ink-1'
      )}
    >
      {text}
      {mine ? <span className='sr-only'> (나)</span> : null}
    </p>
  );
}

const MOVES = [
  { direction: 'up', label: '위로', Icon: Icons.chevronUp },
  { direction: 'down', label: '아래로', Icon: Icons.chevronDown }
] as const;

function MoveButtons({ firm, canMove, onMove }: Pick<CallRowProps, 'firm' | 'canMove' | 'onMove'>) {
  return (
    <div className='flex gap-1'>
      {MOVES.map(({ direction, label, Icon }) => (
        <Button
          key={direction}
          data-move={direction}
          variant='outline'
          size='icon'
          className='size-11 border-line bg-panel hover:bg-surface'
          aria-label={`${firm.name} ${label}`}
          disabled={!canMove(firm.id, direction)}
          // 맨 끝에 닿은 단추도 초점은 지킨다. 키보드로 이어 누르던 자리를 잃지 않는다.
          focusableWhenDisabled
          onClick={() => onMove(firm.id, direction)}
        >
          <Icon aria-hidden />
        </Button>
      ))}
    </div>
  );
}
