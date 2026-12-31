/**
 * @module 책임: `이 학교 지난 낙찰` 칸을 그린다 — 눈금자, 기준보다 높거나 낮았던 횟수, 펼치면 건마다 업체와 값과 차이(PDR-0047 결정 3). 건마다의 글은 접혀
 * 있어도 읽는 도구에는 늘 있다.
 */
import { awardSummary, type PastAwardRow, type PastAwards } from '../judge/past-awards';
import { rulerFigure } from './award-ruler-figure';
import { element, type Children } from './dom';
import { figure } from './figure';
import { section, waitingLine, type Expansion } from './section';

const GAP_WORD = { above: '높음', below: '낮음' } as const;

function gapCell(document: Document, { gap }: PastAwardRow): Children {
  if (gap === null) return [];
  return gap.side === 'same' ? ['같음'] : [gap.points, ' ', element(document, 'i', {}, [GAP_WORD[gap.side]])];
}

function rowsList(document: Document, rows: readonly PastAwardRow[]): HTMLElement {
  return element(document, 'ol', { className: 'dl', testId: 'panel-past-rows' }, rows.map((row) => {
    const winner = element(document, 'span', { className: row.mine ? 'nm me' : 'nm' }, [row.winner]);
    winner.title = row.winner;
    return element(document, 'li', {}, [
      element(document, 'span', {}, [row.when]), ' ',
      winner, ' ',
      element(document, 'b', {}, [row.percent]), ' ',
      element(document, 'em', {}, gapCell(document, row)),
    ]);
  }));
}

/** `floorText`는 `하한율 90%`다. 낙찰이 하나도 없을 때 어느 하한율로 찾았는지 함께 말한다. */
export function pastSection(document: Document, past: PastAwards, floorText: string | null, expansion: Expansion): HTMLElement {
  const base = { id: 'past', tone: 'grey', className: 'pm', name: '지난 낙찰' } as const;
  const title = '이 학교 지난 낙찰';
  if (past.state === 'pending') return section(document, { ...base, title: [title], body: [waitingLine(document, '참빛축산 90.876%, 다온미트 90.312%')], expansion: null });
  if (past.state === 'none') {
    return section(document, { ...base, title: [title], body: [element(document, 'p', { className: 'none' }, [`${floorText ?? '하한율이 같은'} 공고의 낙찰 기록이 없어요`])], expansion: null });
  }
  const summary = awardSummary(past);
  return section(document, {
    ...base,
    title: [title, summary === null ? null : ' ', summary === null ? null : element(document, 'small', { testId: 'panel-past-summary' }, [summary])],
    body: [figure(document, 'ru', rulerFigure(document, past)), rowsList(document, past.rows)],
    expansion,
  });
}
