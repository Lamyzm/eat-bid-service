/**
 * @module 책임: 이용약관·개인정보처리방침 같은 긴 고지 문서의 절·목록·표 모양을 한 곳에 둔다. 두 문서가 같은 글자 단과 간격으로
 * 읽히게 하고, 표는 머리글 칸을 `th`로 두어 화면 읽기 도구가 칸 이름을 함께 읽게 한다.
 */
import type { ReactNode } from 'react';

export function LegalSection({
  id,
  title,
  level = 2,
  children
}: {
  readonly id: string;
  readonly title: string;
  /** 절 안의 작은 절은 3이다. 제목 단계를 건너뛰지 않아야 화면 읽기 도구의 목차가 문서 구조와 맞는다. */
  readonly level?: 2 | 3;
  readonly children: ReactNode;
}) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    // 이름 붙은 section은 region landmark가 되어 조항 수만큼 낭독기의 landmark 목록을 채운다. 구조는 제목 단계가 말하고,
    // id는 조항 앵커로만 쓴다. 한글이 음절에서 끊기지 않도록 낱말 단위 줄바꿈을 두고, 문단·목록만 읽기 좋은 폭에서 멈춘다.
    <section className='grid gap-3 break-keep text-pretty [&_ol]:max-w-prose [&_p]:max-w-prose [&_ul]:max-w-prose'>
      <Heading id={id} className='text-body font-bold text-ink-1'>
        {title}
      </Heading>
      {children}
    </section>
  );
}

export function LegalList({ children }: { readonly children: ReactNode }) {
  return <ul className='grid list-disc gap-1.5 pl-6'>{children}</ul>;
}

export function LegalOrderedList({ children }: { readonly children: ReactNode }) {
  return <ol className='grid list-decimal gap-1.5 pl-6'>{children}</ol>;
}

/** 첫 줄이 머리글이고 줄마다 첫 칸(이름)이 줄 머리인 작은 표다. 칸 수가 많지 않은 고지 표(위탁·국외 이전·보유 기간)만 쓴다. */
export function LegalTable({
  caption,
  head,
  rows
}: {
  readonly caption: string;
  readonly head: readonly string[];
  readonly rows: readonly (readonly [string, ...ReactNode[]])[];
}) {
  return (
    <div className='overflow-x-auto rounded-control border border-line'>
      <table className='w-full border-collapse text-left text-label break-keep break-words'>
        <caption className='sr-only'>{caption}</caption>
        <thead className='bg-panel'>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope='col' className='border-b border-line px-3 py-2 font-semibold'>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([rowName, ...cells]) => (
            <tr key={rowName} className='border-b border-line last:border-b-0'>
              <th scope='row' className='px-3 py-2 align-top font-semibold'>
                {rowName}
              </th>
              {cells.map((cell, cellIndex) => (
                <td key={head[cellIndex + 1] ?? cellIndex} className='px-3 py-2 align-top'>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
