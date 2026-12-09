/**
 * @module 책임: 비슷한 공고 판을 그린다 — 학교 층(첫 공고 표지 포함)과, 같은 지역·같은 품목 층의 센 범위 문장·기초금액·참여 가운데 값 문장·
 * 접힌 품목별 표·지역 고르개와 못 그리는 네 갈래.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';

import type {
  CellsArea,
  CellsCondition,
  CellsPanelView,
  CellsRow,
  CellsSection,
  CellsView,
  SchoolView
} from '../utils/present-cells';
import { areaLayerTitle, EMPTY } from '../utils/present-cells';

const FOCUS = 'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

/** 값이 없는 칸의 `–`는 읽는 기계에 "없음"으로 들린다. */
function Value({ text }: { readonly text: string }) {
  if (text !== EMPTY) return text;
  return (
    <>
      <span aria-hidden>{EMPTY}</span>
      <span className='sr-only'>없음</span>
    </>
  );
}

function Row({ row }: { readonly row: CellsRow }) {
  const total = row.key === 'all';
  return (
    <tr
      data-slot='cells-row'
      data-this={row.isThisAuction ? 'true' : undefined}
      className={cn('border-t border-line', total && 'border-t-2 font-semibold')}
    >
      <th scope='row' className='py-2.5 pr-3 text-start text-label font-semibold'>
        <span className='inline-flex flex-wrap items-center gap-2'>
          {row.label}
          {row.isThisAuction ? (
            <span className='rounded-chip bg-card px-1.5 text-label font-bold text-brand-strong ring-1 ring-brand'>
              <span className='sr-only'>, </span>이 공고
            </span>
          ) : null}
        </span>
      </th>
      <td className='py-2.5 pr-3 text-end text-label tabular-nums'>{row.rounds}</td>
      <td className='py-2.5 pr-3 text-end text-label text-ink-2 tabular-nums'>
        <Value text={row.participation} />
      </td>
      <td className='py-2.5 text-end text-label tabular-nums'>
        <Value text={row.baseAmount} />
      </td>
    </tr>
  );
}

function ItemTable({ view }: { readonly view: CellsView }) {
  return (
    <details data-slot='cells-table' className='group'>
      <summary
        className={cn(
          'pressable inline-flex h-11 cursor-pointer list-none items-center gap-1 rounded-control px-3 text-label font-semibold text-ink-2 hover:bg-press [&::-webkit-details-marker]:hidden',
          FOCUS
        )}
      >
        품목별로 보기
        <Icons.chevronDown aria-hidden className='size-4 group-open:rotate-180 motion-safe:transition-transform' />
      </summary>
      {/* 좁은 폭에서 옆으로 밀리는 표라 키보드로도 닿게 초점을 받는다. */}
      <div
        tabIndex={0}
        role='region'
        aria-label='품목별 공고'
        className={cn('overflow-x-auto rounded-control pt-2', FOCUS)}
      >
        <table className='w-full border-collapse'>
          <caption className='pb-2 text-start text-label text-ink-2'>{view.caption}</caption>
          <thead>
            <tr className='text-label text-ink-3'>
              <th scope='col' className='pr-3 pb-2 text-start font-semibold'>
                품목
              </th>
              <th scope='col' className='pr-3 pb-2 text-end font-semibold'>
                공고
              </th>
              <th scope='col' className='pr-3 pb-2 text-end font-semibold'>
                보통 참여 업체 수
              </th>
              <th scope='col' className='pb-2 text-end font-semibold'>
                보통 기초금액
              </th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row) => (
              <Row key={row.key} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Areas({ areas }: { readonly areas: readonly CellsArea[] }) {
  return (
    <nav aria-label='참가제한지역' className='flex flex-wrap gap-2'>
      {areas.map((area) => (
        <Link
          key={area.key}
          href={area.href}
          scroll={false}
          aria-current={area.current ? 'true' : undefined}
          className={cn(
            'pressable inline-flex h-11 items-center rounded-control border border-line bg-panel px-3 text-label text-ink-2 hover:bg-press',
            area.current && 'border-transparent bg-brand-weak font-bold text-brand-strong',
            FOCUS
          )}
        >
          {area.label}
        </Link>
      ))}
    </nav>
  );
}

/** 센 조건을 칩으로 보인다. 누르는 것이 아니라 읽는 표지다. */
function Conditions({ conditions }: { readonly conditions: readonly CellsCondition[] }) {
  return (
    <ul aria-label='조건' className='flex flex-wrap gap-2'>
      {conditions.map((condition) => (
        <li
          key={condition.label}
          className='rounded-chip bg-muted px-2 py-0.5 text-label text-ink-2'
        >
          {condition.label} <span className='font-semibold text-ink-1'>{condition.value}</span>
        </li>
      ))}
    </ul>
  );
}

function Sentences({ lines }: { readonly lines: readonly string[] }) {
  return (
    <div className='grid gap-1'>
      {lines.map((sentence) => (
        <p key={sentence} className='text-body'>
          {sentence}
        </p>
      ))}
    </div>
  );
}

function School({ school }: { readonly school: SchoolView }) {
  return (
    <section aria-labelledby='cells-school-title' className='grid gap-2'>
      <h3 id='cells-school-title' className='text-label font-bold text-ink-2'>
        이 학교
      </h3>
      {school.kind === 'first' ? (
        <p className='flex flex-wrap items-center gap-2 text-body'>
          <span
            data-slot='school-first-auction'
            className='rounded-chip bg-muted px-1.5 text-label font-semibold text-ink-2'
          >
            {school.label}
          </span>
        </p>
      ) : (
        <>
          <p className='text-label text-pretty text-ink-2'>{school.scope}</p>
          {school.summary.length === 0 ? null : <Sentences lines={school.summary} />}
        </>
      )}
    </section>
  );
}

function Body({ section }: { readonly section: CellsSection }) {
  switch (section.kind) {
    case 'cells': {
      const view = section.view;
      return (
        <>
          {view.areas.length === 0 ? null : <Areas areas={view.areas} />}
          <Conditions conditions={view.conditions} />
          <div className='grid gap-1'>
            {view.scope.map((sentence) => (
              <p key={sentence} className='text-label text-pretty text-ink-2'>
                {sentence}
              </p>
            ))}
          </div>
          {view.summary.length === 0 ? null : <Sentences lines={view.summary} />}
          {view.note === null ? null : <p className='text-label text-ink-2'>{view.note}</p>}
          <ItemTable view={view} />
        </>
      );
    }
    case 'empty':
      return (
        <>
          <Conditions conditions={section.conditions} />
          <EmptyState title={section.sentence} />
        </>
      );
    case 'area-unknown':
      return <EmptyState title='참가제한지역 정보가 없어서 비슷한 공고를 표시할 수 없어요.' />;
    case 'floor-unknown':
      return <EmptyState title='낙찰하한율 정보가 없어서 비슷한 공고를 표시할 수 없어요.' />;
    case 'failed':
      return <ReadFailure subject='비슷한 공고' />;
  }
}

export function CellsPanel({ view }: { readonly view: CellsPanelView }) {
  return (
    <section
      aria-labelledby='cells-title'
      data-slot='cells-panel'
      className='grid gap-4 rounded-panel bg-card px-7 py-5'
    >
      <h2 id='cells-title' className='text-body font-bold'>
        비슷한 공고
      </h2>
      {view.school === null ? null : <School school={view.school} />}
      <section aria-labelledby='cells-area-title' className='grid gap-3'>
        <h3 id='cells-area-title' className='text-label font-bold text-ink-2'>
          {areaLayerTitle(view.section)}
        </h3>
        <Body section={view.section} />
      </section>
    </section>
  );
}
