/**
 * @module 책임: 성적 화면 사업장 판의 위쪽 — 이름·기간·넣은 공고, 결론 표지, 두 줄(eatbid 값·내 값)의 낙찰 수·금액·낙찰 없는 달, 하한 위
 * 비율과 낙찰 비율 줄 — 을 그린다. 결론 표지를 두 줄 바로 위에 둬 큰 결론과 그 근거 숫자가 한눈에 붙어 읽히게 한다.
 */
import { useId, type ReactNode } from 'react';

import { VerdictMark } from '@/entities/auction-ledger/components/verdict-mark';
import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import { TermHelp } from '@/app/(workspace)/review/_components/term-help';
import type { Ratio } from '@/app/(workspace)/review/_utils/report-numbers';
import { NO_VALUE_WORD } from '@/app/(workspace)/review/_utils/report-period';
import type { BusinessReport, SeriesLine } from '../utils/present-report';

/**
 * 두 줄 묶음 머리다. 견준 공고 수가 두 줄의 분모이고, 유찰·결과 모름은 섞였을 때만 뺀 수를 붙인다(결과 화면 띠와 같은 말). eatbid 값이 있던
 * 공고로 견줄 때는 그 바탕을 머리에 적는다 — 아래 `넣은 공고 전체` 줄의 내 낙찰 수와 다른 까닭이 보이지 않으면 내 낙찰을 줄여 보인 것처럼
 * 읽힌다(#1150 총괄 지적). 값이 하나도 없던 기간은 낙찰로 끝난 넣은 공고 전체로 세므로 바탕 말을 붙이지 않는다.
 */
function compareHead(report: BusinessReport): string {
  const base = report.noValue === null ? 'eatbid 값이 있던 공고 ' : '';
  const parts = [`낙찰 · ${base}${formatCount(report.compared)} 중`];
  if (report.failedExcluded > 0) parts.push(`유찰 ${formatCount(report.failedExcluded)} 제외`);
  if (report.unknownExcluded > 0)
    parts.push(`결과 모름 ${formatCount(report.unknownExcluded)} 제외`);
  return parts.join(' · ');
}

function SeriesRow({
  label,
  help,
  note,
  line,
  max,
  tone,
  months,
  noValue
}: {
  readonly label: string;
  /** 줄 이름 옆 뜻 풀이 단추다. */
  readonly help?: ReactNode;
  /** 줄 이름 곁에 붙는 라벨이다. 운영자 판이 eatbid 값 줄에 값 종류를 붙인다(#403). */
  readonly note?: ReactNode;
  readonly line: SeriesLine;
  readonly max: number;
  readonly tone: 'ours' | 'mine';
  readonly months: number;
  readonly noValue: string | null;
}) {
  const id = useId();
  return (
    <tr data-slot={`report-${tone}`} className={cn('h-12', tone === 'ours' && 'bg-brand-weak/50')}>
      <th
        scope='row'
        // 머리 이름에서 `?` 단추만 뺀다. 곁 라벨(운영자 값 종류)은 이름에 남아야 한다.
        aria-labelledby={
          note === undefined || note === null ? `${id}-label` : `${id}-label ${id}-note`
        }
        className={cn(
          'pl-4 text-start text-body font-bold',
          tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
          <span className='inline-flex items-center gap-x-0.5'>
            <span id={`${id}-label`}>{label}</span>
            {help}
          </span>
          {note === undefined || note === null ? null : (
            <span id={`${id}-note`} className='contents'>
              {note}
            </span>
          )}
        </span>
      </th>
      {noValue === null ? (
        <>
          <td aria-hidden className='px-6'>
            <span className='block h-3 overflow-hidden rounded-full bg-press'>
              <span
                className={cn(
                  'block h-full rounded-full',
                  tone === 'ours' ? 'bg-brand' : 'bg-ink-3'
                )}
                style={{ width: `${(line.count / max) * 100}%` }}
              />
            </span>
          </td>
          <td
            className={cn(
              'text-end text-title font-extrabold tabular-nums',
              line.count === 0 ? 'text-ink-2' : tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
            )}
          >
            {formatCount(line.count)}
          </td>
          <td className='text-end text-body font-bold tabular-nums'>{line.amountText ?? '모름'}</td>
          <td className='pr-4 text-end text-label text-ink-2 tabular-nums'>
            {months === 0 ? (
              '–'
            ) : (
              <>
                {months}달 중 <b className='font-bold text-ink-1'>{line.emptyMonths}달</b>
              </>
            )}
          </td>
        </>
      ) : (
        <td colSpan={4} className='pr-4 text-end text-body font-semibold text-ink-2'>
          {noValue}
        </td>
      )}
    </tr>
  );
}

function RatioFact({
  label,
  help,
  ratio
}: {
  readonly label: string;
  readonly help?: ReactNode;
  readonly ratio: Ratio;
}) {
  return (
    <div className='flex items-baseline gap-2'>
      <span className='inline-flex items-center gap-x-0.5 text-label text-ink-2'>
        {label}
        {help}
      </span>
      <b className='text-body font-bold tabular-nums'>{ratio.percentText ?? '–'}</b>
      {ratio.percentText === null ? null : (
        <span className='text-label text-ink-2 tabular-nums'>
          {formatCount(ratio.total)} 중 {formatCount(ratio.part)}
        </span>
      )}
    </div>
  );
}

/**
 * 하한 줄의 뺀 수다. 두 줄 머리가 이미 같은 수를 말하면 다시 쓰지 않는다 — 한 판에 같은 말이 두 번 서지 않게 한다. 두 줄은 eatbid
 * 값이 있던 공고만 세므로 값 없는 공고가 섞이면 하한 줄의 뺀 수가 달라지고, 그때만 따로 적는다.
 */
function excludedText(report: BusinessReport): string | null {
  if (
    report.floor.failedExcluded === report.failedExcluded &&
    report.floor.unknownExcluded === report.unknownExcluded
  )
    return null;
  const parts: string[] = [];
  if (report.floor.failedExcluded > 0)
    parts.push(`유찰 ${formatCount(report.floor.failedExcluded)} 제외`);
  if (report.floor.unknownExcluded > 0)
    parts.push(`결과 모름 ${formatCount(report.floor.unknownExcluded)} 제외`);
  return parts.length === 0 ? null : parts.join(' · ');
}

export function BusinessReportHead({
  report,
  rangeText
}: {
  readonly report: BusinessReport;
  readonly rangeText: string;
}) {
  return (
    <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
      <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
        <h2 id={`business-${report.businessId}-title`} className='text-title font-bold'>
          {report.name}
        </h2>
        <p className='flex gap-x-2.5 text-label text-ink-2 tabular-nums'>
          <span>{rangeText}</span>
          <span>넣은 공고 {formatCount(report.placed)}</span>
        </p>
      </div>
      <VerdictMark verdict={report.verdict} />
    </div>
  );
}

export function BusinessReportTable({
  report,
  rangeText,
  oursNote
}: {
  readonly report: BusinessReport;
  readonly rangeText: string;
  readonly oursNote?: ReactNode;
}) {
  const max = Math.max(report.mine.count, report.ours.count, 1);
  const noValue = report.noValue === null ? null : NO_VALUE_WORD[report.noValue];
  const excluded = excludedText(report);
  return (
    <div className='grid gap-3'>
      <table className='w-full table-fixed border-collapse'>
        <caption className='sr-only'>
          {report.name} {rangeText} 낙찰
        </caption>
        <colgroup>
          <col className='w-72' />
          <col />
          <col className='w-28' />
          <col className='w-36' />
          <col className='w-36' />
        </colgroup>
        <thead>
          <tr className='h-10 border-b border-line text-label font-semibold text-ink-2'>
            <th scope='col' className='pl-4 text-start font-semibold tabular-nums'>
              {compareHead(report)}
            </th>
            <td aria-hidden />
            <th scope='col' aria-label='낙찰' className='text-end font-semibold'>
              <span className='inline-flex items-center gap-x-0.5'>
                <TermHelp term='낙찰' tableHead>
                  eatbid 값이 있는 공고 가운데 낙찰로 끝난 공고 수예요.
                </TermHelp>
                낙찰
              </span>
            </th>
            <th scope='col' className='text-end font-semibold'>
              낙찰 금액
            </th>
            <th scope='col' className='pr-4 text-end font-semibold'>
              낙찰 없는 달
            </th>
          </tr>
        </thead>
        <tbody className='divide-y divide-line'>
          <SeriesRow
            label='eatbid 값'
            help={
              <TermHelp term='eatbid 값'>
                그달이 시작되기 전에 계산해 둔 값이에요. 결과를 보고 고치지 않아요.
              </TermHelp>
            }
            note={oursNote}
            line={report.ours}
            max={max}
            tone='ours'
            months={report.countedMonths}
            noValue={noValue}
          />
          <SeriesRow
            label='내 값'
            line={report.mine}
            max={max}
            tone='mine'
            months={report.countedMonths}
            noValue={null}
          />
        </tbody>
      </table>
      <div
        data-slot='report-floor'
        className='flex flex-wrap items-baseline gap-x-8 gap-y-2 border-t border-line px-4 pt-3'
      >
        {/* 이 줄은 내 값만 센다. 바로 위 eatbid 값 줄과 엮어 읽히지 않게 줄 머리에 이름을 둔다. */}
        <p className='text-label font-bold text-ink-1'>내 값 · 넣은 공고 전체</p>
        <RatioFact label='하한 위 비율' ratio={report.floor.above} />
        <p className='flex items-baseline gap-2'>
          <span className='text-label text-ink-2'>하한미달</span>
          <b
            className={cn(
              'text-body font-bold tabular-nums',
              report.floor.below > 0 ? 'text-danger' : 'text-ink-1'
            )}
          >
            {formatCount(report.floor.below)}
          </b>
        </p>
        <RatioFact
          label='낙찰 비율'
          help={
            <TermHelp term='낙찰 비율'>
              하한 위 비율과 낙찰 비율에는 유찰과 결과 모름 공고를 넣지 않아요.
            </TermHelp>
          }
          ratio={report.floor.won}
        />
        {excluded === null ? null : (
          <p className='ml-auto text-label text-ink-2 tabular-nums'>{excluded}</p>
        )}
      </div>
    </div>
  );
}
