/**
 * @module 책임: 최근 줄 목록에 새 줄이 맨 위로 붙는 모습을 그린다. 목록을 읽는 중이면 새 줄을 끼우지 않고 떠 있는 단추로 수를 알리며, 단추는 배치를 밀지
 * 않는다(ADR 0129 결정 4). 줄의 생김새는 칸이 준다.
 */
'use client';

import { useDeferredValue, useLayoutEffect, useRef, type ReactNode } from 'react';

import { arrivedSentence, LiveList, queuedText } from '@/capabilities/live-intake';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useHeldRows } from '../_hooks/use-held-rows';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import { LANE_NOUN, type IntakeLane } from '../_utils/intake-mark';
import './feed.css';

/** 새 목록을 열 때 먼저 그리는 줄 수다. 2560×1305 창에서 처음 보이는 줄이 열다섯이다. */
const FIRST_ROWS = 16;

interface FeedListProps<Row> {
  readonly lane: IntakeLane;
  readonly label: string;
  /** 이 줄들이 걸린 조건이다. 바뀌면 새 목록으로 보고 맨 위부터 보인다. */
  readonly scope: string;
  readonly rows: readonly Row[];
  /** 서버가 이 줄들을 읽은 시각이다. */
  readonly asOf: string;
  /** 조건을 통과한 전체 수다. 줄보다 많으면 어디까지 보이는지 말한다. */
  readonly total: number;
  /** 조건을 바꿔 새 줄을 받는 중이다. */
  readonly refreshing: boolean;
  readonly rowKey: (row: Row) => string;
  readonly renderRow: (row: Row) => ReactNode;
  /** 줄이 하나도 없을 때의 글이다. */
  readonly empty: string;
  /** 줄이 끝난 자리에서 나머지를 볼 수 있는 화면으로 가는 링크다. */
  readonly more?: ReactNode;
}

export function FeedList<Row>({
  lane,
  label,
  scope,
  rows,
  asOf,
  total,
  refreshing,
  rowKey,
  renderRow,
  empty,
  more
}: FeedListProps<Row>) {
  const marks = useIntakeMarks();
  const { held, onReadingChange, showWaiting } = useHeldRows({ scope, rows, asOf }, rowKey);
  const { flash } = held;
  const noun = LANE_NOUN[lane];
  return (
    <div
      data-slot='feed'
      data-live-region
      aria-busy={refreshing}
      className={cn('transition-opacity', refreshing && 'opacity-60')}
    >
      {/* 알림 자리는 그대로 두고 글만 새로 만든다. 자리째 새로 생기면 읽기 도구가 처음부터 든 글을 읽지 않는다. */}
      <p role='status' className='sr-only'>
        <span key={flash?.id}>
          {arrivedSentence(
            noun,
            flash === null ? null : { id: flash.id, count: flash.keys.length, asOf: flash.asOf },
            marks?.asOf ?? null
          )}
        </span>
      </p>
      {held.waiting > 0 ? (
        <div className='sticky top-2 z-10 flex h-0 justify-center'>
          <Button variant='default' size='md' onClick={showWaiting} className='shadow-md'>
            <Icons.chevronUp aria-hidden />
            {queuedText(noun, held.waiting)}
          </Button>
        </div>
      ) : null}
      {held.shown.length === 0 ? (
        <p className='px-2.5 py-8 text-control text-ink-3'>{empty}</p>
      ) : (
        <NewList key={held.latest.scope} rows={held.shown}>
          {(drawn) => (
            <>
              <LiveList
                groups={[{ key: 'recent', hasHead: false, rows: drawn }]}
                rowKey={rowKey}
                renderRow={renderRow}
                label={label}
                flash={flash}
                focus={held.focus}
                onReadingChange={onReadingChange}
              />
              {drawn.length === held.shown.length && total > drawn.length ? (
                <div className='flex flex-wrap justify-center gap-x-4 gap-y-1 px-2.5 pt-4 pb-2 text-label text-ink-3'>
                  <p>최근 {formatCount(drawn.length)}까지 보여요</p>
                  {more}
                </div>
              ) : null}
            </>
          )}
        </NewList>
      )}
    </div>
  );
}

/**
 * 새 목록은 자료 판의 맨 위부터 보인다. 앞 목록을 내려 둔 자리에서 시작하면 첫 줄을 놓친다. 처음에는 눈에 보이는 줄만 그리고 나머지는 바로 이어 그려, 누른 뒤
 * 60줄을 기다리지 않는다. 그 뒤에 온 새 줄은 미루지 않는다. 강조와 초점이 그 줄을 바로 찾는다.
 */
function NewList<Row>({
  rows,
  children
}: {
  readonly rows: readonly Row[];
  readonly children: (drawn: readonly Row[]) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const all = useDeferredValue(true, false);
  useLayoutEffect(() => {
    ref.current?.closest('[data-slot=tile-sheet-scroll]')?.scrollTo({ top: 0 });
  }, []);
  return <div ref={ref}>{children(all ? rows : rows.slice(0, FIRST_ROWS))}</div>;
}
