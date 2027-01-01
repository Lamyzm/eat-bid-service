/**
 * @module 책임: 브라우저 창 전체에서 누를 단추가 어디 있는지 짚는 작은 그림을 그린다. 큰 사진은 단추 둘레만 보이므로 창의 어느 쪽을 봐야
 * 하는지는 이 그림이 말한다(#1596).
 */
import { PLACE_ALT, type InstallPlace } from '../utils/install-steps';

const INK = 'var(--eb-figure-ink-2)';
const FAINT = 'var(--eb-figure-bar)';
const DOT = 'var(--eb-figure-line)';
const PAPER = 'var(--eb-figure-paper)';
const POINT = 'var(--eb-figure-point)';

const PUZZLE_PATH =
  'M9.2 5.2a2 2 0 1 1 4 0H17a1.3 1.3 0 0 1 1.3 1.3v3.3a2 2 0 1 1 0 4V18a1.3 1.3 0 0 1-1.3 1.3H6A1.3 1.3 0 0 1 4.7 18v-3.6a2.1 2.1 0 0 0 0-4.2V6.5A1.3 1.3 0 0 1 6 5.2z';
const E_PATH = 'M7 12.3h9.6a4.8 4.8 0 1 0-1.5 3.5';
const PIN_PATH = 'M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v7';

/** 416×250 그림에서 파란 e 단추와 퍼즐 단추의 가로 자리다. 엣지는 단추 오른쪽에 아이콘이 더 있다. */
const BUTTONS = { chrome: { e: 316, puzzle: 344 }, edge: { e: 287, puzzle: 315 } } as const;

/** 짚을 점과 `여기예요` 표의 자리다. */
function pointOf(place: InstallPlace, at: { readonly e: number; readonly puzzle: number }) {
  if (place === 'pin') {
    const x = at.puzzle - 34;
    return { x, y: 143, radius: 15, sayX: at.puzzle - 172, sayY: 205, lineX: x - 10, lineY: 155 };
  }
  const x = place === 'check' ? at.e : at.puzzle;
  return { x, y: 51, radius: 16, sayX: x - 96, sayY: 106, lineX: x - 7, lineY: 66 };
}

function BrandE({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <>
      <rect x={x} y={y} width='18' height='18' rx='4.5' fill='var(--eb-brand)' />
      <path
        transform={`translate(${x} ${y}) scale(.75)`}
        d={E_PATH}
        fill='none'
        stroke={PAPER}
        strokeWidth='3.2'
        strokeLinecap='round'
      />
    </>
  );
}

/** 퍼즐 단추를 누르면 열리는 확장 목록이다. */
function ExtensionList({ puzzle }: { readonly puzzle: number }) {
  return (
    <g>
      <rect
        x={puzzle - 146}
        y='66'
        width='158'
        height='112'
        rx='12'
        fill={PAPER}
        stroke={DOT}
        strokeWidth='1.5'
      />
      <rect x={puzzle - 130} y='82' width='70' height='9' rx='4.5' fill={DOT} />
      <rect x={puzzle - 130} y='101' width='112' height='7' rx='3.5' fill={FAINT} />
      <BrandE x={puzzle - 130} y={134} />
      <rect x={puzzle - 104} y='139' width='40' height='8' rx='4' fill={DOT} />
      <path
        transform={`translate(${puzzle - 44} 133) scale(.85)`}
        d={PIN_PATH}
        fill='none'
        stroke={INK}
        strokeWidth='2.2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <circle cx={puzzle - 6} cy='143' r='1.8' fill={INK} />
    </g>
  );
}

export function InstallMap({
  place,
  edge
}: {
  readonly place: InstallPlace;
  readonly edge: boolean;
}) {
  const at = edge ? BUTTONS.edge : BUTTONS.chrome;
  const { x, y, radius, sayX, sayY, lineX, lineY } = pointOf(place, at);
  const withE = place === 'check';
  return (
    <svg
      data-slot='install-map'
      viewBox='0 0 416 250'
      preserveAspectRatio='xMinYMin meet'
      role='img'
      aria-label={`${edge ? '엣지' : '크롬'} 창 오른쪽 위에 있는 ${PLACE_ALT[place]}`}
    >
      <rect x='1' y='1' width='414' height='248' rx='12' fill={PAPER} />
      <path
        d='M1 33V13A12 12 0 0 1 13 1H403A12 12 0 0 1 415 13V33Z'
        fill={edge ? 'var(--eb-figure-tabs-edge)' : 'var(--eb-figure-tabs)'}
      />
      <path d='M12 33V19a8 8 0 0 1 8-8h84a8 8 0 0 1 8 8v14z' fill={PAPER} />
      <path
        d='M338 17h9M360 12.5h9v9h-9zM383 12.5l9 9M392 12.5l-9 9'
        fill='none'
        stroke={edge ? PAPER : INK}
        strokeWidth='1.8'
      />
      <g fill={DOT}>
        <circle cx='20' cy='51' r='5' />
        <circle cx='38' cy='51' r='5' />
        <circle cx='56' cy='51' r='5' />
        <circle cx={edge ? 344 : 374} cy='51' r='7' />
        <circle cx={edge ? 368 : 396} cy='51' r='3' />
        {edge ? <rect x='380' y='43' width='28' height='16' rx='8' /> : null}
      </g>
      <rect
        x='74'
        y='41'
        width={(withE ? at.e : at.puzzle) - 94}
        height='20'
        rx='10'
        fill='var(--eb-figure-address)'
      />
      {withE ? <BrandE x={at.e - 9} y={42} /> : null}
      <path
        transform={`translate(${at.puzzle - 10} 41) scale(.85)`}
        d={PUZZLE_PATH}
        fill='none'
        stroke={INK}
        strokeWidth='2.2'
        strokeLinejoin='round'
      />
      <path d='M1 70H415' stroke={FAINT} />
      <g fill='var(--eb-figure-grey)'>
        <rect x='24' y='92' width='150' height='18' rx='6' />
        <rect x='24' y='126' width='230' height='10' rx='5' />
        <rect x='24' y='146' width='200' height='10' rx='5' />
        <rect x='24' y='176' width='368' height='52' rx='10' />
      </g>
      {place === 'pin' ? <ExtensionList puzzle={at.puzzle} /> : null}
      <circle cx={x} cy={y} r={radius} fill='none' stroke={POINT} strokeWidth='5' />
      <path
        d={`M${lineX} ${lineY}L${sayX + (place === 'pin' ? 30 : 34)} ${sayY + (place === 'pin' ? 0 : 2)}`}
        stroke={POINT}
        strokeWidth='2.5'
      />
      <rect x={sayX - 24} y={sayY} width='92' height='34' rx='17' fill={POINT} />
      <text
        x={sayX + 22}
        y={sayY + 23}
        fill='var(--eb-figure-on-point)'
        fontSize='17'
        fontWeight='700'
        textAnchor='middle'
      >
        여기예요
      </text>
      <rect
        x='1'
        y='1'
        width='414'
        height='248'
        rx='12'
        fill='none'
        stroke={DOT}
        strokeWidth='1.5'
      />
    </svg>
  );
}
