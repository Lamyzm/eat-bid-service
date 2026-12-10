/**
 * @module 책임: 감시 평가기가 연 위반을 원장 전체 목록 하나로 그린다(#576). 서버 순서(긴급 먼저, 최근 먼저)를 그대로 쓴다.
 *
 * 위반을 모드 줄에 붙이지 않는다 — 원장에 모드 열이 없고, key·detail 글을 다시 읽어 모드를 뽑으면 문자열이 정체성이 된다(AGENTS 2).
 */
import type { MonitoringViolation } from '@/api/operator';
import { EmptyState } from '@/shared/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { ToneTag } from '@/shared/ui/tone-tag';

import { agoText, momentText } from '@/app/(admin)/admin/collection/_utils/present-collection';

/** runbook은 저장소 안 경로다. 저장소는 공개라 주소 앞부분을 상수로 둔다. */
const RUNBOOK_BASE = 'https://github.com/Lamyzm/eat-bid-service/blob/main/';
/** 저장소 안 상대 경로만 링크로 만든다. `..`나 다른 꼴이 오면 다른 저장소로 새지 않게 글자로만 보인다. */
const RUNBOOK_PATH = /^(?!\/)(?!.*\.\.)[A-Za-z0-9_./#-]+$/u;

const HEAD = 'px-2.5 text-label font-medium text-ink-3';
const CELL = 'px-2.5 py-2 align-top';

function SeverityTag({ severity }: { readonly severity: MonitoringViolation['severity'] }) {
  return severity === 'critical' ? (
    <ToneTag tone='danger'>긴급</ToneTag>
  ) : (
    <ToneTag tone='caution'>주의</ToneTag>
  );
}

export function ViolationList({
  violations,
  observedAt,
  lastEvaluationAt
}: {
  readonly violations: readonly MonitoringViolation[];
  readonly observedAt: string;
  /**
   * 평가기가 마지막으로 돈 시각. 돌지 않았으면 0건은 "괜찮다"가 아니고, 돌았어도 평가기가 멈췄으면 0건이 굳는다 — 그래서 0건
   * 문장 바로 아래에 마지막 감시의 경과를 붙인다. 멈췄는지는 판정하지 않는다(평가 주기가 계약에 없다).
   */
  readonly lastEvaluationAt: string | null;
}) {
  if (violations.length === 0) {
    return lastEvaluationAt === null ? (
      <EmptyState title='감시 기록이 없어요' />
    ) : (
      <EmptyState
        title='열린 경보가 없어요'
        description={`마지막 감시 ${agoText(lastEvaluationAt, observedAt)}`}
      />
    );
  }
  return (
    <Table aria-labelledby='collection-violations-title' className='table-fixed'>
      <colgroup>
        <col className='w-20' />
        <col />
        <col className='w-44' />
        <col className='w-28' />
        <col className='w-24' />
        <col className='w-24' />
        <col className='w-24' />
      </colgroup>
      <TableHeader>
        <TableRow className='border-line'>
          <TableHead scope='col' className={HEAD}>
            심각도
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            경보
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            규칙
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            처음 본 때
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            마지막 확인
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            마지막 알림
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            <span className='sr-only'>대응 문서</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {violations.map((violation) => (
          <TableRow key={violation.violationId} className='border-line'>
            <TableCell className={CELL}>
              <SeverityTag severity={violation.severity} />
            </TableCell>
            <TableCell className={`${CELL} whitespace-normal`}>
              <p className='flex items-center gap-1.5 text-body font-bold text-ink-1'>
                {violation.observation === 'unobserved' ? (
                  <ToneTag tone='neutral'>데이터 부족</ToneTag>
                ) : null}
                <span className='min-w-0'>{violation.title}</span>
              </p>
              {/* 접으면 한 줄로 자르고 펼치면 같은 글이 그대로 늘어난다. 펼친 본문에 한 번 더 쓰면 읽기 도구가 두 번 읽는다. */}
              <details className='group text-label text-ink-3'>
                <summary className='cursor-pointer truncate group-open:break-keep group-open:whitespace-pre-wrap group-open:[overflow-wrap:anywhere]'>
                  {violation.detail}
                </summary>
                <p className='mt-1 break-all'>{violation.violationKey}</p>
              </details>
            </TableCell>
            <TableCell
              className={`${CELL} truncate text-label text-ink-2`}
              title={violation.expectationKey}
            >
              {violation.expectationKey}
            </TableCell>
            <TableCell className={`${CELL} tabular-nums`}>
              <span className='block text-body text-ink-1'>
                {agoText(violation.firstSeenAt, observedAt)}
              </span>
              <span className='block text-label text-ink-3'>
                {momentText(violation.firstSeenAt)}
              </span>
            </TableCell>
            <TableCell className={`${CELL} text-body text-ink-1 tabular-nums`}>
              {agoText(violation.lastSeenAt, observedAt)}
            </TableCell>
            <TableCell className={`${CELL} text-body text-ink-1 tabular-nums`}>
              {violation.lastNotifiedAt === null
                ? '보낸 적 없음'
                : agoText(violation.lastNotifiedAt, observedAt)}
            </TableCell>
            <TableCell className={CELL}>
              {RUNBOOK_PATH.test(violation.runbook) ? (
                <a
                  href={`${RUNBOOK_BASE}${violation.runbook}`}
                  target='_blank'
                  rel='noreferrer'
                  aria-label={`${violation.title} 대응 문서, 새 탭`}
                  className='text-body text-brand-strong hover:underline'
                >
                  대응 문서
                </a>
              ) : (
                <span className='block max-w-40 text-label whitespace-normal text-ink-3 [overflow-wrap:anywhere]'>
                  {violation.runbook}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
