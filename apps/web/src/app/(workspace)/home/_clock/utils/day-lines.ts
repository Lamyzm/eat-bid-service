/**
 * @module 책임: 시계 칸 오른쪽의 큰 수와 그 아래 줄(값이 있는 공고, 계산 전, 하한율 88%, 또는 들어온 결과)을 정한다. 줄의 수를 더하면 큰 수가 된다.
 */
import { formatCount } from '@/shared/lib/number-format';

import { comingDayName } from '@/app/(workspace)/home/_utils/national-days';
import {
  RESULT_LABEL,
  RESULT_ORDER,
  type NoticeResult
} from '@/app/(workspace)/home/_utils/notices';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import type { LastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import type { DayPhase } from './day-board';
import type { DayOpenings } from './day-openings';
import type { DayNotice } from './day-notices';
import { absentWord, FLOOR_88, NO_PASS, NOT_OFFERED, NOT_YET } from './notice-word';

export interface DayLine {
  readonly label: string;
  readonly value: string;
  readonly isWon: boolean;
  /** 이름과 값이 한 줄에 서기에는 긴 글이다. 큰 창에서는 값이 이름 아래에 선다. */
  readonly isStacked: boolean;
}

export interface DayTotal {
  readonly title: string;
  /** 아직 읽지 못한 수면 null이다. */
  readonly count: number | null;
  readonly lines: readonly DayLine[];
}

const RECOMMEND = 'eatbid 추천';
/** 칸이 가장 낮을 때도 잘리지 않는 줄 수다. */
const MOST_LINES = 3;

const line = (label: string, value: string, isWon = false): DayLine => ({
  label,
  value,
  isWon,
  isStacked: false
});

/**
 * 값이 있거나 공고를 열면 값이 나오는 공고는 `eatbid 추천`이다. 공고 하나는 한 줄에만 든다.
 *
 * @param floor88Count 목록을 끝까지 읽지 못했을 때 서버가 센 하한율 88% 공고 수다. 끝까지 읽었으면 null이다.
 */
function valueLines(
  notices: readonly DayNotice[],
  floor88Count: number | null
): readonly DayLine[] {
  const states = notices.flatMap(({ isOpen, valueState }) => (isOpen ? [valueState] : []));
  const absentLines = (countOf: (word: string) => number) =>
    [NOT_YET, FLOOR_88, NOT_OFFERED].flatMap((word) =>
      countOf(word) > 0 ? [line(word, formatCount(countOf(word)))] : []
    );
  const absent = absentLines((word) =>
    floor88Count === null
      ? states.filter((state) => absentWord(state) === word).length
      : word === FLOOR_88
        ? floor88Count
        : 0
  );
  if (states.includes('no-pass')) return [line(RECOMMEND, NO_PASS), ...absent];
  // 공고가 아주 많은 날에는 일부만 읽는다. 일부의 수를 하루의 수처럼 쓰지 않는다.
  if (floor88Count !== null) return absent;
  if (states.includes(null)) return [line(RECOMMEND, '–')];
  const recommended = states.filter((state) => absentWord(state) === null).length;
  return [line(RECOMMEND, formatCount(recommended)), ...absent];
}

/** 읽지 못한 갈래와 그 갈래를 언제까지 수집했는지다. 시각을 모르면 null이고, 제때 읽은 갈래는 없다. */
export type UnreadLanes = Readonly<Partial<Record<IntakeLane, LastCollected | null>>>;

const collectedLines = (since: LastCollected | null): readonly DayLine[] =>
  since === null
    ? []
    : [
        {
          ...line(since.noun === null ? '마지막 수집' : `${since.noun} 마지막 수집`, since.at),
          isStacked: true
        }
      ];

function resultCounts({ results, waiting }: DayOpenings) {
  const of = (wanted: NoticeResult) => results.filter((result) => result === wanted).length;
  const pending = of('roster-pending');
  return { of, pending, resulted: results.length - pending, waiting: waiting.length };
}

type ResultCounts = ReturnType<typeof resultCounts>;

function incomingLines(counts: ResultCounts, unread: UnreadLanes): readonly DayLine[] {
  const pending =
    counts.pending > 0 ? [line(RESULT_LABEL['roster-pending'], formatCount(counts.pending))] : [];
  if (counts.pending + counts.resulted === 0) return [line('개찰 전', formatCount(counts.waiting))];
  if (counts.resulted === 0) return [...pending, ...collectedLines(unread.results ?? null)];
  return [
    ...pending,
    line('결과 나옴', formatCount(counts.resulted)),
    line('오늘 낙찰', formatCount(counts.of('won')), true)
  ];
}

/** 결과가 모두 나온 뒤에만 결과마다의 수를 말한다. 명단이 덜 나왔으면 들어오는 동안과 같은 줄을 쓴다. */
function finishedLines(counts: ResultCounts, unread: UnreadLanes): readonly DayLine[] {
  if (counts.pending > 0 || counts.resulted === 0) return incomingLines(counts, unread);
  const lines = RESULT_ORDER.filter((result) => result === 'won' || counts.of(result) > 0).map(
    (result) => ({ result, count: counts.of(result) })
  );
  const shown = lines.length > MOST_LINES ? lines.slice(0, MOST_LINES - 1) : lines;
  const rest = lines.slice(shown.length).reduce((sum, { count }) => sum + count, 0);
  return [
    ...shown.map(({ result, count }) =>
      line(RESULT_LABEL[result], formatCount(count), result === 'won')
    ),
    ...(rest > 0 ? [line('그 밖', formatCount(rest))] : [])
  ];
}

export interface DayTotalInput {
  readonly phase: DayPhase;
  readonly day: string;
  readonly today: string;
  readonly notices: readonly DayNotice[];
  readonly openCount: number;
  readonly floor88Count: number | null;
  readonly unread: UnreadLanes;
  /** 오늘 개찰하는 내 공고다. */
  readonly openings: DayOpenings;
}

export function dayTotal({
  phase,
  day,
  today,
  notices,
  openCount,
  floor88Count,
  unread,
  openings
}: DayTotalInput): DayTotal {
  const results = resultCounts(openings);
  if (phase === 'late')
    return {
      title: '오늘 결과',
      count: results.resulted + results.pending,
      lines: finishedLines(results, unread)
    };
  const title = `${comingDayName(day, today)} 넣을 공고`;
  // 공고를 읽지 못했으면 0건이라고 하지 않는다.
  if (openCount === 0 && unread.notices !== undefined)
    return { title, count: null, lines: collectedLines(unread.notices) };
  if (phase === 'mid') return { title, count: openCount, lines: incomingLines(results, unread) };
  return {
    title,
    count: openCount,
    lines: openCount === 0 ? [] : valueLines(notices, floor88Count)
  };
}
