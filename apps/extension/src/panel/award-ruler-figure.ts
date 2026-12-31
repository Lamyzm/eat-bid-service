/**
 * @module 책임: 지난 낙찰 다섯 건과 기준(추천이나 넣은 값)을 가로 눈금자 하나에 그린다. 자리는 judge의 `award-ruler`가 셈하고, 여기서는 칸의 높이에 맞춰
 * 무엇까지 적을지와 색을 정한다.
 */
import { rulerLayout } from '../judge/award-ruler';
import type { AwardGap, PastAwards } from '../judge/past-awards';
import { svg } from './dom';
import type { Draw } from './figure';

type Rows = Extract<PastAwards, { state: 'rows' }>;

/** 이보다 낮은 칸에는 달만 적는다. 값과 차이까지 적으면 글자가 아래 칸에 겹친다. 기준이 있으면 표지와 차이 줄이 더 든다. */
const FULL_HEIGHT = { withBase: 88, alone: 68 } as const;
/** 이름표 사이의 가장 좁은 간격이다. 값을 적으면 값의 폭이, 달만 적으면 달의 폭이 정한다. 해가 다르거나 같은 달이 겹치면 달 자리의 글이 길다. */
const LABEL_GAP = { full: 52, month: 32, date: 44 } as const;
const FLAG = { '넣은 값': { width: 98, fill: 'var(--eb-tile-blue)', dot: 'var(--eb-tile-blue)' }, 추천: { width: 86, fill: 'var(--eat-ink)', dot: 'var(--eb-tile-teal-mark)' } } as const;
const SIGN = { above: '+', below: '−', same: '' } as const;

const gapText = (gap: AwardGap): string => (gap.side === 'same' ? '같음' : `${SIGN[gap.side]}${gap.points}`);

export function rulerFigure(document: Document, { rows, base }: Rows): Draw {
  const shape = (tag: string, attributes: Readonly<Record<string, string | number>>) => svg(document, tag, attributes);
  const text = (x: number, y: number, className: string, words: string) => svg(document, 'text', { x, y, class: className, 'text-anchor': 'middle' }, [words]);
  return (width, height) => {
    const short = height < (base === null ? FULL_HEIGHT.alone : FULL_HEIGHT.withBase);
    const flag = base === null ? null : FLAG[base.label];
    const layout = rulerLayout({ width, percents: rows.map((row) => row.percent), base: base?.percent ?? null, labelGap: LABEL_GAP[!short ? 'full' : rows.some((row) => row.when.length > 3) ? 'date' : 'month'], flagWidth: flag?.width ?? 0 });
    // 기준이 없으면 표지가 없어 선을 위로 올린다.
    const y = base !== null ? 30 : short ? 20 : 24;
    const nodes = layout.ticks.map(({ x, major }) => shape('path', { d: `M${x} ${y - (major ? 6 : 4)}V${y}`, stroke: 'var(--tick)', 'stroke-width': 1.5 }));
    nodes.push(shape('path', { d: `M0 ${y}H${width}`, stroke: 'var(--axis)', 'stroke-width': 2 }));
    if (base !== null && flag !== null && layout.base !== null) {
      nodes.push(
        shape('rect', { x: layout.base.flag - flag.width / 2, y: 0, width: flag.width, height: 20, rx: 6, fill: flag.fill }),
        text(layout.base.flag, 14.6, 'fl', `${base.label} ${base.percent}`),
        shape('path', { d: `M${layout.base.x} 20V${y}`, stroke: flag.dot, 'stroke-width': 2 }),
      );
    }
    rows.forEach((row, index) => {
      const point = layout.points[index];
      if (point === undefined) return;
      if (Math.abs(point.label - point.x) > 2) nodes.push(shape('path', { d: `M${point.x} ${y + 6}L${point.label} ${y + 13}`, stroke: 'var(--tick)', 'stroke-width': 1.5 }));
      nodes.push(shape('circle', { cx: point.x, cy: y, r: 5.5, fill: 'var(--eb-tile-won)', stroke: 'var(--eb-panel)', 'stroke-width': 1.5 }), text(point.label, y + 24, 'mo', row.when));
      if (short) return;
      nodes.push(text(point.label, y + 40, 'wo', row.percent));
      if (row.gap !== null) nodes.push(text(point.label, y + 55.5, 'ga', gapText(row.gap)));
    });
    if (flag !== null && layout.base !== null) nodes.push(shape('circle', { cx: layout.base.x, cy: y, r: 7, fill: flag.dot, stroke: 'var(--eb-panel)', 'stroke-width': 2.5 }));
    return nodes;
  };
}
