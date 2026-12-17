/**
 * @module 책임: 분포 그림 ECharts 인스턴스 하나의 수명(필요한 부품만 지연 로딩·폭과 밝게·어둡게 따라 다시 그리기·버리기·로딩 실패)과
 * 짚은 막대·내 점 하나(마우스 또는 방향키)를 쥐고 그 자리를 그림에 강조한다.
 */
'use client';

import { type KeyboardEvent, useEffect, useRef, useState } from 'react';

import { nearestPoint } from '@/shared/ui/plot/nearest-point';

import {
  type DistributionPalette,
  distributionOption,
  stackMarks
} from '../utils/distribution-option';
import type { DistributionView } from '../utils/distribution-view';

/** 짚을 수 있는 자리 하나다. 막대는 구간 순번, 점은 `view.marks` 순번이다. */
export interface ChartTarget {
  readonly id: string;
  readonly kind: 'bin' | 'mark';
  readonly index: number;
  /** 그림 틀 왼쪽 위에서 잰 막대 꼭대기·점 가운데 자리(px)다. 팁이 여기에 붙는다. */
  readonly x: number;
  readonly y: number;
}

type EchartsSetup = typeof import('../utils/echarts-setup');
type Chart = ReturnType<EchartsSetup['init']>;

/** 점에서 이만큼(px) 안이면 막대보다 점을 짚는다. 점 칸은 막대 아래 따로 있어 막대와 다투지 않는다. */
const MARK_RADIUS = 10;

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
    brand: token('--color-brand'),
    ink: token('--color-ink-1'),
    muted: token('--color-ink-3'),
    line: token('--color-line'),
    panel: token('--color-panel'),
    danger: token('--color-danger'),
    dangerWeak: token('--color-danger-weak'),
    font: style.fontFamily
  };
}

/** 지금 그린 그림에서 짚을 자리 전부를 가로 순서(같은 가로면 막대 먼저)로 낸다. 빈 구간 막대는 읽을 것이 없어 건너뛴다. */
function targetsOf(chart: Chart, view: DistributionView): ChartTarget[] {
  const bins = view.bins.flatMap((bin, index): ChartTarget[] => {
    if (bin.count === 0) return [];
    const middle = (Number(bin.fromPp) + Number(bin.toPp)) / 2;
    const [x = 0, y = 0] = chart.convertToPixel({ seriesIndex: 0 }, [middle, bin.count]);
    return [{ id: `bin-${index}`, kind: 'bin', index, x, y }];
  });
  const marks = stackMarks(view).map((mark, index): ChartTarget => {
    const [x = 0, y = 0] = chart.convertToPixel({ seriesIndex: 1 }, [mark.x, mark.row]);
    return { id: `mark-${index}`, kind: 'mark', index, x, y };
  });
  return [...bins, ...marks].toSorted(
    (left, right) =>
      left.x - right.x || Number(left.kind === 'mark') - Number(right.kind === 'mark')
  );
}

/**
 * `view`가 바뀌면 그림을 새로 만든다. 부르는 쪽은 표시 모델을 렌더마다 새로 짓지 않는다(server에서 받은 값이거나 `useMemo`).
 * 반환의 `failed`는 ECharts를 받지 못한 상태다 — 그림 칸은 빈 채로 두지 않고 요약 글을 보인다. `onKeyDown`·`onBlur`는 그림 틀에 단다.
 */
export function useDistributionChart(element: HTMLDivElement | null, view: DistributionView) {
  const [active, setActive] = useState<ChartTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const chartRef = useRef<Chart | null>(null);
  const targetsRef = useRef<readonly ChartTarget[]>([]);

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
          chartRef.current = chart;
          const draw = () => {
            chart.resize();
            // 색은 그릴 때마다 테마에서 읽는다. 캔버스 라이브러리라 CSS 변수가 바뀌어도 스스로 다시 칠하지 않는다.
            chart.setOption(distributionOption(view, chart.getWidth(), readPalette(element)), true);
            const targets = targetsOf(chart, view);
            targetsRef.current = targets;
            // 폭이 바뀌면 짚은 자리의 좌표도 바뀐다. 같은 막대·점을 새 좌표로 옮겨 쥔다 — 처음 그린 뒤 크기 감시가 한 번 더 그려도
            // 방금 방향키로 짚은 자리가 풀리지 않게.
            setActive((previous) =>
              previous === null
                ? null
                : (targets.find((target) => target.id === previous.id) ?? null)
            );
          };
          draw();
          const resize = new ResizeObserver(draw);
          resize.observe(element);
          // 밝게·어둡게는 `<html>`의 class로 바뀐다(eatbid.css). 바뀌면 같은 그림을 새 색으로 다시 그린다.
          const theme = new MutationObserver(draw);
          theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
          const zr = chart.getZr();
          const onMove = (event: { offsetX: number; offsetY: number }) => {
            const marks = targetsRef.current.filter((target) => target.kind === 'mark');
            const near = nearestPoint(marks, event.offsetX, event.offsetY, MARK_RADIUS);
            if (near !== null) return setActive(near);
            const [x] = chart.convertFromPixel({ seriesIndex: 0 }, [event.offsetX, event.offsetY]);
            const index = view.bins.findIndex(
              (bin) => x !== undefined && x >= Number(bin.fromPp) && x < Number(bin.toPp)
            );
            setActive(
              targetsRef.current.find(
                (target) => target.kind === 'bin' && target.index === index
              ) ?? null
            );
          };
          const onLeave = () => setActive(null);
          zr.on('mousemove', onMove);
          zr.on('globalout', onLeave);
          cleanup = () => {
            resize.disconnect();
            theme.disconnect();
            zr.off('mousemove', onMove);
            zr.off('globalout', onLeave);
            chartRef.current = null;
            targetsRef.current = [];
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
      // 그림을 새로 만들면 앞 그림의 자리는 뜻이 없다.
      setActive(null);
    };
  }, [element, view]);

  // 짚은 자리를 그림에도 진하게 보인다 — 팁만 뜨고 어느 막대·점인지 그림에서 못 찾는 일이 없게.
  useEffect(() => {
    const chart = chartRef.current;
    if (chart === null) return;
    chart.dispatchAction({ type: 'downplay' });
    if (active !== null)
      chart.dispatchAction({
        type: 'highlight',
        seriesIndex: active.kind === 'bin' ? 0 : 1,
        dataIndex: active.index
      });
  }, [active]);

  const step = (delta: number) => {
    const order = targetsRef.current;
    if (order.length === 0) return;
    const index = order.findIndex((target) => target.id === active?.id);
    const next =
      index === -1
        ? delta > 0
          ? 0
          : order.length - 1
        : Math.min(order.length - 1, Math.max(0, index + delta));
    setActive(order[next] ?? null);
  };

  return {
    active,
    failed,
    onKeyDown: (event: KeyboardEvent<Element>) => {
      // 조합 키(Shift+←/→ 옮기기, Ctrl 확대 등)는 그림을 품은 판·브라우저의 몫이다.
      if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') step(1);
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') step(-1);
      else if (event.key === 'Home') setActive(targetsRef.current[0] ?? null);
      else if (event.key === 'End') setActive(targetsRef.current.at(-1) ?? null);
      // 짚은 것이 없으면 Esc를 삼키지 않는다 — 그림을 품은 창·시트가 Esc로 닫히게 둔다.
      else if (event.key === 'Escape' && active !== null) setActive(null);
      else return;
      event.preventDefault();
    },
    onBlur: () => setActive(null)
  };
}
