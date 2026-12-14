/**
 * @module 책임: 분포 그림이 쓰는 ECharts 부품(막대·점·격자·면·선, SVG 그리기)만 한 번 등록하고 `init`을 내준다.
 *
 * 이 파일 하나를 동적으로 부르므로 ECharts는 그림이 보일 때만 받고, named import라 쓰지 않는 차트·부품은 묶음에 들지 않는다(ADR 0058).
 */
import { BarChart, ScatterChart } from 'echarts/charts';
import { GridComponent, MarkAreaComponent, MarkLineComponent } from 'echarts/components';
import { init, use as register } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

register([
  BarChart,
  ScatterChart,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  SVGRenderer
]);

export { init };
