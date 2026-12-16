/**
 * @module 책임: 그림 판 머리의 도구 띠 한 줄 — 왼쪽 무리(보기·기간·조건, 갈래 사이 세로 금)와 오른쪽 끝 자리(크게 보기·설정) — 의 배치를
 * 소유한다. 무엇을 넣을지는 부르는 판이 정한다(screen-system §9.6).
 */
import { Children, Fragment, type ReactNode } from 'react';

export function PlotBand({
  children,
  end
}: {
  /** 왼쪽 무리의 갈래들이다(분절 단추·조건 단추). 갈래 사이에 세로 금이 선다. */
  readonly children?: ReactNode;
  /** 오른쪽 끝 자리다. 크게 보기 아이콘 단추가 늘 맨 끝에 선다. */
  readonly end?: ReactNode;
}) {
  const items = Children.toArray(children);
  if (items.length === 0 && end === undefined) return null;
  return (
    // 좁은 판(375)에서는 갈래가 다음 줄로 내려갈 수 있다. 세로 금이 줄 끝에 홀로 남지 않게 판이 좁으면 금 대신 틈으로 가른다.
    <div data-slot='plot-band' className='@container/plot-band'>
      <div className='flex min-h-chip flex-wrap items-center gap-x-2 gap-y-2 @md/plot-band:gap-x-1'>
        {items.map((item, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- 띠 갈래는 부르는 판이 정한 고정 순서라 자리가 곧 정체다
          <Fragment key={index}>
            {index === 0 ? null : (
              <span
                aria-hidden='true'
                className='mx-1.5 hidden h-4 w-px bg-line @md/plot-band:block'
              />
            )}
            {item}
          </Fragment>
        ))}
        {end === undefined ? null : <div className='ml-auto flex items-center gap-1'>{end}</div>}
      </div>
    </div>
  );
}
