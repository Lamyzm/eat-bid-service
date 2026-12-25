/**
 * @module 책임: 색 판 아래 흰 면(학교와 공고명, 확인 줄, 색 칸 둘과 펼친 면, 사이트로 가는 줄, 바닥의 계정 줄)의 DOM을 그린다. 어느 줄에 무엇을 쓸지는
 * judge의 `NoticeFacts`·`PanelModels`·`PastAwards`가 정하고, 여기서는 모르는 줄을 빼고 그리기만 한다.
 */
import type { NoticeFacts } from '../judge/notice-facts';
import type { PastAwards } from '../judge/past-awards';
import type { PanelModels } from '../judge/value-models-view';
import { element, outIcon, plusIcon, type Children } from './dom';
import { skeleton } from './hero';

/** 펼칠 수 있는 색 칸이다. */
export type TileId = 'models' | 'past';

/** 학교 이름을 아직 모르는 공고의 제목이다. */
const UNKNOWN_NOTICE = '지금 보는 공고';

/** `placeholder`는 불러오는 동안 자리를 지킬 글이다. null이면 모르는 줄을 빼고, 있으면 읽는 도구에서만 뺀다. */
function row(document: Document, label: string, value: string | null, testId: string, placeholder: string | null = null): HTMLElement | null {
  if (value === null && placeholder === null) return null;
  const node = element(document, 'div', {}, [
    element(document, 'dt', {}, [label]),
    element(document, 'dd', { testId }, [value ?? skeleton(document, placeholder ?? '')]),
  ]);
  if (value === null) node.setAttribute('aria-hidden', 'true');
  return node;
}

/**
 * 제목은 학교, 그 아래 줄은 공고명이다. Server가 공고를 아직 알려 주지 않았으면(로그인 전, 열린 공고에 없음) 제목을 `지금 보는 공고`로 둔다. 불러오는
 * 중에는 eaT에서 읽은 기초금액과 공고번호만 글자이고 나머지는 자리만 지킨다.
 */
export function noticeRows(document: Document, notice: NoticeFacts, waiting: boolean): HTMLElement {
  const known = notice.school ?? notice.title;
  const heading: Children = known !== null ? [known]
    : waiting ? [skeleton(document, '학교 이름 자리'), element(document, 'span', { className: 'sr' }, [UNKNOWN_NOTICE])] : [UNKNOWN_NOTICE];
  const subline = notice.school !== null ? notice.title : null;
  return element(document, 'section', { testId: 'panel-notice' }, [
    element(document, 'h2', { className: 'sch', testId: 'panel-notice-head' }, heading),
    subline === null
      ? (waiting && known === null ? element(document, 'p', { className: 'cap' }, [skeleton(document, '2026년 12월 구매 공고')]) : null)
      : element(document, 'p', { className: 'cap', testId: 'panel-notice-title' }, [subline]),
    element(document, 'dl', { className: 'ls' }, [
      row(document, '기초금액', notice.baseAmount, 'panel-notice-base'),
      row(document, '마감', notice.closes, 'panel-notice-closes', waiting ? '12-28 10:00' : null),
      row(document, '공고번호', notice.bidNo, 'panel-notice-bid-no'),
      row(document, '하한율', notice.floorRate, 'panel-notice-floor', waiting ? '90%' : null),
      row(document, '참여 업체 수', notice.bidders, 'panel-notice-bidders'),
    ]),
  ]);
}

interface TileFace {
  readonly id: TileId;
  readonly tone: 'teal' | 'amber';
  readonly title: string;
  readonly inner: Children;
  /** 펼친 면이다. 더 보일 것이 없으면 null이고 칸은 눌리지 않는다. */
  readonly more: (() => Children) | null;
}

function modelsFace(document: Document, models: PanelModels): TileFace {
  const wins = element(document, 'span', { className: 'bx' }, models.lines.map((line) =>
    element(document, 'span', { className: line.selected ? 'me' : '' }, [element(document, 'b', {}, [line.winsText]), ` ${line.name}`])));
  return {
    id: 'models',
    tone: 'teal',
    title: models.title,
    inner: [element(document, 'span', { className: 'cap' }, [models.noRecord ? '낙찰 기록 없음' : '이 값이면 낙찰']), models.noRecord ? null : wins],
    more: () => [
      models.basisText === null ? null : element(document, 'p', { className: 'basis' }, [models.basisText]),
      ...models.lines.map((line) => element(document, 'div', { className: 'md', testId: 'panel-model-line' }, [
        element(document, 'p', { className: 'h' }, [line.name, element(document, 'span', {}, [line.percent === null ? '–' : `${line.percent}%`]),
          // 접힌 칸은 선정 모델을 색으로만 나타낸다. 보지 못하는 사람도 알게 글로 남긴다.
          line.selected ? element(document, 'span', { className: 'sr' }, [', 이번 달 선정']) : null]),
        line.description === '' ? null : element(document, 'p', {}, [line.description]),
      ])),
    ],
  };
}

/** 지난 낙찰은 하한율이 같은 공고만 센다. 기록이 없을 때도 하한율을 적어, 다른 하한율의 낙찰까지 없다고 읽히지 않게 한다. */
function pastFace(document: Document, past: Extract<PastAwards, { state: 'rows' | 'none' }>, floorRate: string | null): TileFace {
  const face = { id: 'past', tone: 'amber', title: '이 학교 지난 낙찰' } as const;
  if (past.state === 'none') {
    const scope = floorRate === null ? '같은 하한율' : `하한율 ${floorRate}`;
    return { ...face, inner: [element(document, 'span', { className: 'cap' }, [`${scope} 기록 없음`])], more: null };
  }
  const { latest, rest } = past;
  // 한 줄이라도 지난해면 모든 줄의 날짜 칸을 넓혀 업체 이름이 같은 자리에서 시작한다.
  const lineClass = rest.some((line) => line.day.length > 5) ? 'pw year' : 'pw';
  const newest = element(document, 'span', { className: 'cap one' }, [`${latest.day} ${latest.winner}`]);
  newest.title = latest.winner;
  return {
    ...face,
    inner: [
      element(document, 'span', { className: 'n' }, [latest.percent, element(document, 'small', {}, ['%'])]),
      newest,
    ],
    more: rest.length === 0 ? null : () => rest.map((line) => element(document, 'div', { className: lineClass, testId: 'panel-past-row' }, [
      element(document, 'span', {}, [line.day]), element(document, 'span', {}, [line.winner]), element(document, 'b', {}, [`${line.percent}%`]),
    ])),
  };
}

const EXTENSION_ID = 'panel-tile-more';

function tile(document: Document, face: TileFace, open: boolean, onToggle: (id: TileId) => void): HTMLElement {
  const inner = [element(document, 'span', { className: 'tt' }, [face.title]), ...face.inner];
  const testId = `panel-${face.id}`;
  if (face.more === null) return element(document, 'div', { className: `tile t-${face.tone}`, testId }, inner);
  const node = element(document, 'button', { className: `tile t-${face.tone}${open ? ' on' : ''}`, testId }, [...inner, element(document, 'span', { className: 'pl' }, [plusIcon(document)])]);
  node.type = 'button';
  node.setAttribute('aria-expanded', String(open));
  if (open) node.setAttribute('aria-controls', EXTENSION_ID);
  node.addEventListener('click', () => onToggle(face.id));
  return node;
}

/** 아직 모르는 칸이다. 이름과 자리는 그대로 두어 값이 와도 아래가 밀리지 않는다. */
function waitingTile(document: Document, id: TileId): HTMLElement {
  return element(document, 'div', { className: `tile t-${id === 'models' ? 'teal' : 'amber'}`, testId: `panel-${id}` }, [
    element(document, 'span', { className: 'tt' }, [id === 'models' ? '모델 3개' : '이 학교 지난 낙찰']),
    element(document, 'span', { className: 'n' }, [skeleton(document, '88.912%')]),
  ]);
}

export interface Tiles {
  /** `waiting`은 불러오는 중, null은 칸이 없는 상태다. */
  readonly models: PanelModels | 'waiting' | null;
  readonly past: PastAwards | null;
  /** 이 공고의 하한율 글자(`90%`)다. 모르면 null이다. */
  readonly floorRate: string | null;
  readonly open: TileId | null;
  readonly onToggle: (id: TileId) => void;
}

/**
 * 색 칸 둘이다. 누른 칸은 제자리에 있고 같은 색 면이 그 아래로 이어진다. 하나를 펼치면 다른 하나는 접힌다.
 */
export function tilePair(document: Document, tiles: Tiles): HTMLElement | null {
  const slots: ({ readonly id: TileId; readonly face: TileFace | null })[] = [];
  if (tiles.models !== null) slots.push({ id: 'models', face: tiles.models === 'waiting' ? null : modelsFace(document, tiles.models) });
  if (tiles.past !== null) slots.push({ id: 'past', face: tiles.past.state === 'pending' ? null : pastFace(document, tiles.past, tiles.floorRate) });
  if (slots.length === 0) return null;
  const opened = slots.find(({ id, face }) => id === tiles.open && face?.more != null)?.face ?? null;
  const place = slots.length === 1 ? 'one' : opened?.id;
  const more = opened?.more == null ? null : element(document, 'div', { className: `ext t-${opened.tone} at-${place}`, testId: 'panel-tile-more' }, opened.more());
  if (more !== null) more.id = EXTENSION_ID;
  return element(document, 'section', { className: slots.length === 1 ? 'pair one' : 'pair' }, [
    ...slots.map(({ id, face }) => (face === null ? waitingTile(document, id) : tile(document, face, opened?.id === id, tiles.onToggle))),
    more,
  ]);
}

/** 패널을 떠나 사이트에서 이 공고를 여는 줄이다. */
export function siteRow(document: Document, onClick: () => void): HTMLButtonElement {
  const node = element(document, 'button', { className: 'txt go', testId: 'panel-open-auction' }, ['eatbid에서 이 공고 보기', outIcon(document)]);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
