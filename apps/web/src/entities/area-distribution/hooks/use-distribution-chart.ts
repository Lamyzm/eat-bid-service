/**
 * @module 책임: 분포 그림 ECharts 인스턴스 하나의 수명(필요한 모듈만 지연 로딩·폭 따라 다시 그리기·버리기)과 가리킨 막대 하나의 hover 상태를 쥔다.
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

type ChartCore = typeof import('echarts/core');

// ECharts는 그림이 보일 때만 받는다. 첫 화면 묶음에 넣지 않으려고 core와 쓰는 부품만 동적으로 부른다(05 §5.7, ADR 0058).
let loading: Promise<ChartCore> | null = null;
function loadEcharts(): Promise<ChartCore> {
  loading ??= Promise.all([
    import('echarts/core'),
    import('echarts/charts'),
    import('echarts/components'),
    import('echarts/renderers')
  ]).then(([core, charts, components, renderers]) => {
    core.use([
      charts.BarChart,
      charts.ScatterChart,
      components.GridComponent,
      components.MarkAreaComponent,
      components.MarkLineComponent,
      renderers.SVGRenderer
    ]);
    return core;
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

export function useDistributionChart(element: HTMLDivElement | null, view: DistributionView) {
  const [hovered, setHovered] = useState<HoveredBin | null>(null);

  useEffect(() => {
    if (element === null) return;
    let disposed = false;
    let cleanup = () => {};
    void loadEcharts().then((core) => {
      if (disposed) return;
      const chart = core.init(element, undefined, { renderer: 'svg' });
      const draw = () => {
        chart.resize();
        chart.setOption(distributionOption(view, chart.getWidth(), readPalette(element)), true);
      };
      draw();
      const observer = new ResizeObserver(draw);
      observer.observe(element);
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
        observer.disconnect();
        zr.off('mousemove', onMove);
        zr.off('globalout', onLeave);
        chart.dispose();
      };
    });
    return () => {
      disposed = true;
      cleanup();
    };
  }, [element, view]);

  return hovered;
}
