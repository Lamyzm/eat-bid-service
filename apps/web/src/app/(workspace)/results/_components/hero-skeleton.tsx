/**
 * @module 책임: 결과 뼈대의 답 상자 자리를 실제 답 상자와 같은 글자 단 세 줄(이름표·답 숫자·한 줄)로 잡는다. 높이를 숫자로 맞추지 않고
 * 같은 글자 단을 쓰므로 글자 크기가 바뀌어도 첫 화면에서 아래 칸이 밀리지 않는다.
 */
export function HeroSkeleton() {
  return (
    <div
      data-slot='results-hero'
      className='mx-2 mt-3 flex flex-col gap-0.5 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:mt-2 max-sm:px-4 max-sm:py-3'
    >
      <span className='text-label'>&nbsp;</span>
      <span className='text-value font-bold'>&nbsp;</span>
      <span className='text-label'>&nbsp;</span>
    </div>
  );
}
