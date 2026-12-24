/** @module 책임: 월별 보고를 그 달로 여는 주소를 만든다. 지금은 성적 화면이 보고를 보이고, `내 계정`의 지난 리포트(#1092)가 서면 여기 한 곳만 바꾼다. */
export type MonthlyReportRoute = `/review?month=${string}`;

/** @param month 개찰 달이다(`2026-11`). */
export function buildMonthlyReportRoute(month: string): MonthlyReportRoute {
  return `/review?month=${encodeURIComponent(month)}`;
}
