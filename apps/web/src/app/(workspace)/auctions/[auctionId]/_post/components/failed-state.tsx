/**
 * @module 책임: 유찰·결과 모름 공고의 첫 판 한 덩이(무슨 일인지와 개찰 시각)를 값이 놓인 자리 판 자리에 그린다. 명단이 있으면 화면이 그 아래에
 * 명단 판을 이어 둔다.
 */
export function FailedState({
  title,
  detail
}: {
  readonly title: string;
  readonly detail: string | null;
}) {
  return (
    <section
      data-slot='failed-state'
      className='grid min-h-130 place-content-center gap-1 rounded-panel bg-panel px-panel py-10 text-center shadow-panel'
    >
      <h2 className='text-heading font-bold text-ink-1'>{title}</h2>
      {detail === null ? null : <p className='text-table text-ink-3'>{detail}</p>}
    </section>
  );
}
