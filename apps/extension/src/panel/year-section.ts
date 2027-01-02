/**
 * @module 책임: `최근 1년` 칸을 그린다 — 지금 로그인한 사업장의 낙찰 건수와 eatbid 값의 낙찰 건수, 펼치면 달마다 두 막대(PDR-0047 결정 4). 계정의 다른
 * 사업장을 더하지 않는다.
 */
import type { RecentYear, YearMonth } from '../judge/recent-year';
import { element, svg, type Children } from './dom';
import { figure, type Draw } from './figure';
import { section, waitingLine, type Expansion } from './section';

type Known = Extract<RecentYear, { state: 'known' }>;

const MINE = 'var(--eb-tile-won)';
const OURS = 'var(--eb-tile-teal-mark)';
/** 두 막대 위에 건수를 나란히 적을 수 있는 가장 좁은 달 하나의 폭이다. 두 자리 수가 있으면 더 넓어야 옆 숫자와 닿지 않는다. */
const ROOM_ON_BARS = { one: 24, two: 46 } as const;
/** 달 이름을 적는 자리와, 막대 위가 좁을 때 그 아래에 건수를 적는 한 줄의 높이다. */
const FOOT = 20;
const COUNT_LINE = 17;

/**
 * 건수는 폭과 상관없이 늘 적는다. 막대 위에 나란히 들어가지 않으면 달 이름 아래에 내 낙찰과 eatbid 값을 한 줄씩 적는다. 순서와 색은 위의 두 건수와
 * 같다.
 */
function bars(document: Document, months: readonly YearMonth[]): Draw {
  const text = (x: number, y: number, className: string, words: string) => svg(document, 'text', { x, y, class: className, 'text-anchor': 'middle' }, [words]);
  return (width, height) => {
    const slot = width / months.length;
    const most = Math.max(1, ...months.flatMap((month) => [month.mine ?? 0, month.ours ?? 0]));
    const onBars = slot >= (most > 9 ? ROOM_ON_BARS.two : ROOM_ON_BARS.one);
    const top = onBars ? 18 : 2;
    const floor = height - FOOT - (onBars ? 0 : COUNT_LINE * 2);
    const bar = Math.min(slot * 0.36, 30);
    const gap = Math.max(2, slot * 0.05);
    return months.flatMap((month, index) => {
      const center = slot * (index + 0.5);
      // 견줄 수 있는 공고가 없던 달은 두 막대를 그리지 않는다. 0건은 바닥에 얇게 남긴다.
      const pair = ([[month.mine, center - gap / 2 - bar, MINE, 'wo'], [month.ours, center + gap / 2, OURS, 'ea']] as const).flatMap(([count, x, fill, className], line) => {
        if (count === null) return [];
        const tall = Math.max(2, (count / most) * (floor - top));
        const y = floor - tall;
        const written = onBars ? text(x + bar / 2, y - 5, className, String(count)) : text(center, floor + FOOT + COUNT_LINE * (line + 1) - 5, className, String(count));
        return [svg(document, 'rect', { x, y, width: bar, height: tall, rx: Math.min(4, bar / 3), fill }), written];
      });
      // 열두 이름이 다 들어가지 않으면 숫자만 적는다.
      const name = slot > 32 || index === 0 ? month.label : month.label.replace('월', '');
      return [...pair, text(center, floor + FOOT - 4, 'mo', name)];
    });
  };
}

function count(document: Document, color: string, label: Children, value: number | null, most: number, testId: string): HTMLElement {
  const swatch = element(document, 'i');
  swatch.style.background = color;
  const fill = element(document, 'i');
  fill.style.background = color;
  fill.style.width = `${((value ?? 0) / most) * 100}%`;
  const track = element(document, 'dd', { className: 'br' }, [fill]);
  track.setAttribute('aria-hidden', 'true');
  return element(document, 'div', {}, [
    element(document, 'dt', {}, [swatch, ...label]),
    element(document, 'dd', { testId }, value === null ? ['–'] : [String(value), element(document, 'small', {}, ['건'])]),
    track,
  ]);
}

function counts(document: Document, { mine, ours }: Known): HTMLElement {
  const most = Math.max(1, mine ?? 0, ours ?? 0);
  return element(document, 'dl', { className: 'tw' }, [
    count(document, MINE, ['내 낙찰'], mine, most, 'panel-year-mine'),
    // 좁은 한 줄에서는 `eatbid 값`까지만 보이고, 넓으면 `이었다면`이 붙는다.
    count(document, OURS, [element(document, 'span', {}, ['eatbid 값', element(document, 'span', { className: 'if' }, ['이었다면'])])], ours, most, 'panel-year-ours'),
  ]);
}

/** 두 건수를 어디서 셌는지다. 사이트 홈·공고 상세의 글과 같다(#1707). */
function basis(document: Document, { compared }: Known): HTMLElement {
  const words = compared === 0 ? 'eatbid 값과 비교할 공고가 아직 없어요' : `비교한 공고 ${compared.toLocaleString('ko-KR')}건 기준`;
  return element(document, 'p', { className: 'basis', testId: 'panel-year-basis' }, [words]);
}

function monthsList(document: Document, months: readonly YearMonth[]): HTMLElement {
  return element(document, 'ul', { className: 'sr' }, months.map(({ label, mine, ours }) => element(document, 'li', {}, [mine === null ? `${label} 비교한 공고 없음` : `${label} 내 낙찰 ${mine}건, eatbid 값 ${ours}건`])));
}

/** `alone`은 넣은 사업장 칸이 없어 그만큼 자리가 남는 화면이다. 건수를 크게 쓰고 막대를 붙인다. */
export function yearSection(document: Document, year: RecentYear, firmName: string | null, alone: boolean, expansion: Expansion): HTMLElement {
  const base = { id: 'year', tone: 'teal', className: alone ? 'ym tall' : 'ym', name: '최근 1년' } as const;
  const title = expansion.open && firmName !== null ? `${firmName} 최근 1년` : '최근 1년';
  if (year.state === 'pending') return section(document, { ...base, title: [title], body: [waitingLine(document, '내 낙찰 11건 eatbid 값')], expansion: null });
  if (year.state === 'unlinked') return section(document, { ...base, title: [title], body: [element(document, 'p', { className: 'none' }, ['투찰 기록을 아직 못 찾았어요'])], expansion: null });
  return section(document, {
    ...base,
    className: expansion.open ? 'yt' : base.className,
    title: [title],
    body: [counts(document, year), basis(document, year), element(document, 'div', { className: 'hi' }, [figure(document, 'yr', bars(document, year.months)), monthsList(document, year.months)])],
    expansion,
  });
}
