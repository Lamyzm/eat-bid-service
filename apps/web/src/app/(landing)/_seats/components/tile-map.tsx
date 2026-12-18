/**
 * @module 책임: 랜딩 여러 사업장 칸의 시도 타일 지도(시도 하나 = 같은 크기 칸 하나, ADR 0106 꼴)를 그린다. 시안 L1이 브라우저에서
 * 그리던 것을 서버에서 같은 수치로 그린다. 사업장 수는 예시다(이름은 시도까지만, 실제 고객 위치가 아니다).
 */
import { cssVars } from '@/shared/lib/css-vars';

const TILES: ReadonlyArray<readonly [string, number, number]> = [
  ['서울', 1, 0],
  ['강원', 2, 0],
  ['인천', 0, 1],
  ['경기', 1, 1],
  ['충북', 2, 1],
  ['경북', 3, 1],
  ['충남', 0, 2],
  ['세종', 1, 2],
  ['대전', 2, 2],
  ['대구', 3, 2],
  ['울산', 4, 2],
  ['전북', 1, 3],
  ['경남', 3, 3],
  ['부산', 4, 3],
  ['광주', 0, 4],
  ['전남', 1, 4],
  ['제주', 1, 6]
];
const SEATS: Readonly<Record<string, number>> = {
  경남: 4,
  부산: 2,
  울산: 1,
  대구: 1,
  경북: 1,
  전남: 1,
  경기: 1,
  충남: 1
};
const STEP = 76;

export function TileMap() {
  let order = 0;
  return (
    <svg
      className='tmap'
      width='380'
      height='470'
      viewBox='0 0 380 532'
      role='img'
      aria-label='시도별 사업장 수 예시 지도, 모두 12곳'
    >
      {TILES.map(([name, column, row]) => {
        const x = column * STEP;
        const y = row * STEP;
        const count = SEATS[name];
        const lit = count === undefined ? undefined : 'h';
        const delay = count === undefined ? null : (0.5 + order++ * 0.035).toFixed(3);
        return (
          <g key={name}>
            <rect className={lit} x={x} y={y} width='68' height='68' rx='12' />
            <text className={lit} x={x + 34} y={y + 28} textAnchor='middle'>
              {name}
            </text>
            {delay === null ? null : (
              <g className='d' style={cssVars({ '--k': delay })}>
                <circle cx={x + 34} cy={y + 48} r='11' />
                <text x={x + 34} y={y + 52.5} textAnchor='middle'>
                  {count}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
