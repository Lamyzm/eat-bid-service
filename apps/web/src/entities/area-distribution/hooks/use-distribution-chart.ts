/**
 * @module 책임: 분포 그림 ECharts 인스턴스 하나의 수명(필요한 부품만 지연 로딩·폭과 밝게·어둡게 따라 다시 그리기·버리기·로딩 실패)과
 * 가리킨 막대 하나의 hover 상태를 쥔다.
 */
'use client';

import { useEffect, useState } from 'react';

import { type DistributionPalette, distributionOption } from '../utils/distribution-option';
import type { DistributionView } from '../utils/distribution-view';

export interface HoveredBin {
  readonly index: number;
  /** 그림 틀 왼쪽 위에서 잰 막대 꼭대기 자리(px)다. 팁이 여기에 붙는다. */
  readonly x: number;
  readonly y: number;
}

type EchartsSetup = typeof import('../utils/echarts-setup');

// ECharts는 그림이 보일 때만 받는다(05 §5.7, ADR 0058). 받기에 실패하면(배포 직후 묶음 이름이 바뀐 때 등) 다음 그림이 다시 시도하게 비운다.
let loading: Promise<EchartsSetup> | null = null;
function loadEcharts(): Promise<EchartsSetup> {
  loading ??= import('../utils/echarts-setup').catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

function readPalette(element: HTMLElement): DistributionPalette {
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    bar: token('--color-ink-2'),
    ink: token('--color-ink-1'),
    muted: token('--color-ink-3'),
    line: token('--color-line'),
    panel: token('--color-panel'),
    danger: token('--color-danger'),
    dangerWeak: token('--color-danger-weak'),
    font: style.fontFamily
  };
}

/**
 * `view`가 바뀌면 그림을 새로 만든다. 부르는 쪽은 표시 모델을 렌더마다 새로 짓지 않는다(server에서 받은 값이거나 `useMemo`).
 * 반환의 `failed`는 ECharts를 받지 못한 상태다 — 그림 칸은 빈 채로 두지 않고 요약 글을 보인다.
 */
export function useDistributionChart(element: HTMLDivElement | null, view: DistributionView) {
  const [hovered, setHovered] = useState<HoveredBin | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (element === null) return;
    let disposed = false;
    let cleanup = () => {};
    loadEcharts().then(
      (echarts) => {
        if (disposed) return;
        setFailed(false);
        // 그리기에서 던진 예외도 받기 실패와 같이 요약 글로 물러선다. 빈 그림 칸을 남기지 않는다.
        try {
          const chart = echarts.init(element, undefined, { renderer: 'svg' });
          const draw = () => {
            chart.resize();
            // 색은 그릴 때마다 테마에서 읽는다. 캔버스 라이브러리라 CSS 변수가 바뀌어도 스스로 다시 칠하지 않는다.
            chart.setOption(distributionOption(view, chart.getWidth(), readPalette(element)), true);
          };
          draw();
          const resize = new ResizeObserver(draw);
          resize.observe(element);
          // 밝게·어둡게는 `<html>`의 class로 바뀐다(eatbid.css). 바뀌면 같은 그림을 새 색으로 다시 그린다.
          const theme = new MutationObserver(draw);
          theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
          const zr = chart.getZr();
          const onMove = (event: { offsetX: number; offsetY: number }) => {
            const [x] = chart.convertFromPixel({ seriesIndex: 0 }, [event.offsetX, event.offsetY]);
            const index = view.bins.findIndex(
              (bin) => x !== undefined && x >= Number(bin.fromPp) && x < Number(bin.toPp)
            );
            const bin = view.bins[index];
            if (bin === undefined) return setHovered(null);
            const middle = (Number(bin.fromPp) + Number(bin.toPp)) / 2;
            const [px = 0, py = 0] = chart.convertToPixel({ seriesIndex: 0 }, [middle, bin.count]);
            setHovered({ index, x: px, y: py });
          };
          const onLeave = () => setHovered(null);
          zr.on('mousemove', onMove);
          zr.on('globalout', onLeave);
          cleanup = () => {
            resize.disconnect();
            theme.disconnect();
            zr.off('mousemove', onMove);
            zr.off('globalout', onLeave);
            chart.dispose();
          };
        } catch {
          setFailed(true);
        }
      },
      () => {
        if (!disposed) setFailed(true);
      }
    );
    return () => {
      disposed = true;
      cleanup();
      // 그림을 새로 만들면 앞 그림의 막대 자리는 뜻이 없다.
      setHovered(null);
    };
  }, [element, view]);

  return { hovered, failed };
}
