/**
 * @module 책임: 최근 줄 목록에 새 줄이 맨 위로 붙는 모습을 그린다. 목록을 읽는 중이면 새 줄을 끼우지 않고 떠 있는 단추로 수를 알리며, 단추는 배치를 밀지
 * 않는다(ADR 0129 결정 4). 줄의 생김새는 칸이 준다.
 */
'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { LiveList, presentIntakeHeader } from '@/capabilities/live-intake';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useHeldRows } from '../_hooks/use-held-rows';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import type { IntakeLane } from '../_utils/intake-mark';
import './feed.css';

const NOUN = { notices: '공고', results: '결과' } as const;

interface FeedListProps<Row> {
  readonly lane: IntakeLane;
  readonly label: string;
  /** 이 줄들이 걸린 조건이다. 바뀌면 새 목록으로 보고 맨 위부터 보인다. */
  readonly scope: string;
  readonly rows: readonly Row[];
  /** 조건을 통과한 전체 수다. 줄보다 많으면 어디까지 보이는지 말한다. */
  readonly total: number;
  /** 조건을 바꿔 새 줄을 받는 중이다. */
  readonly refreshing: boolean;
  readonly rowKey: (row: Row) => string;
  readonly renderRow: (row: Row) => ReactNode;
  /** 줄이 하나도 없을 때의 글이다. */
  readonly empty: string;
}

export function FeedList<Row>({
  lane,
  label,
  scope,
  rows,
  total,
  refreshing,
  rowKey,
  renderRow,
  empty
}: FeedListProps<Row>) {
  const marks = useIntakeMarks();
  const { held, onReadingChange, showWaiting } = useHeldRows({ scope, rows }, rowKey);
  const { arrived, arrivedKey, waiting } = presentIntakeHeader({
    noun: NOUN[lane],
    lane,
    status: marks,
    showCollecting: false,
    batch:
      held.flash === null || marks === null
        ? null
        : { id: held.flash.id, count: held.flash.keys.length, asOf: marks.asOf },
    queued: held.waiting,
    outside: 0,
    reload: false,
    paused: false
  });
  return (
    <div
      data-slot='feed'
      data-live-region
      aria-busy={refreshing}
      className={cn('transition-opacity', refreshing && 'opacity-60')}
    >
      <p key={arrivedKey} role='status' className='sr-only'>
        {arrived}
      </p>
      {waiting.kind === 'queued' ? (
        <div className='sticky top-2 z-10 flex h-0 justify-center'>
          <Button variant='default' size='md' onClick={showWaiting} className='shadow-md'>
            <Icons.chevronUp aria-hidden />
            {waiting.text}
          </Button>
        </div>
      ) : null}
      {held.shown.length === 0 ? (
        <p className='px-2.5 py-8 text-control text-ink-3'>{empty}</p>
      ) : (
        <FromTop key={held.latest.scope}>
          <LiveList
            groups={[{ key: 'recent', hasHead: false, rows: held.shown }]}
            rowKey={rowKey}
            renderRow={renderRow}
            label={label}
            flash={held.flash}
            focus={held.focus}
            onReadingChange={onReadingChange}
          />
          {total > held.shown.length ? (
            <p className='px-2.5 pt-4 pb-2 text-center text-label text-ink-3'>
              최근 {formatCount(held.shown.length)}까지 보여요
            </p>
          ) : null}
        </FromTop>
      )}
    </div>
  );
}

/** 새 목록은 자료 판의 맨 위부터 보인다. 앞 목록을 내려 둔 자리에서 시작하면 첫 줄을 놓친다. */
function FromTop({ children }: { readonly children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.closest('[data-slot=tile-sheet-scroll]')?.scrollTo({ top: 0 });
  }, []);
  return <div ref={ref}>{children}</div>;
}
