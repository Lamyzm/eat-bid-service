/**
 * @module 책임: 계획 판정의 문턱 셋을 한 곳에 둔다(#375). 값의 근거는 웹 화면 예산과 운영 표 크기이며, 바꿀 때는 판정이
 * 운영 복원본과 합성 DB에서 같게 나오는지 `plan-report.ts`로 다시 대조한다.
 */
import type { PlanThresholds } from "./plan-findings";

export const planThresholds: Omit<PlanThresholds, "relationRows"> = {
  // 운영에서 10만 행이 넘는 표는 core 투찰·개정본·코드 다리와 mart 요약들이다(2026-12-09 실측). 그보다 작은 기준정보 표
  // (기관 1만, 업체 1만, 코드값 3만6천)는 통째로 읽어도 수십 ms다.
  largeRelationRows: 100_000,
  // 화면 한 장을 만드는 정렬이 10만 행을 넘으면 work_mem(16MB)을 넘겨 디스크 정렬이 되고, 그것은 화면 조회가 아니라 집계다.
  largeSortRows: 100_000,
  // 화면이 받는 행은 목록 한 장(50) 또는 분석 점 상한(5천)이다. 5만 행 결과는 서버가 다시 줄이는 집계를 DB 밖에서 하는 것이다.
  largeResultRows: 50_000,
};
