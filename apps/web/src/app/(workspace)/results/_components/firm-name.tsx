/**
 * @module 책임: 좁은 칸의 업체 이름 하나를 그린다 — 법인 꼴 앞머리를 뗀 이름을 눈에, 온 이름을 낭독에 준다. 떼어 낼 앞머리가 없으면
 * 이름 하나만 둔다.
 */
import { shortFirmName } from '@/app/(workspace)/results/_utils/present-results-businesses';

export function FirmName({ name }: { readonly name: string }) {
  const short = shortFirmName(name);
  // 줄인 이름과 온 이름이 같으면 눈·낭독 두 벌을 두지 않는다. 두 벌이면 보이는 글이 aria-hidden이라 기계 검사(화면 문법의 줄 안 빈칸)가
  // 보이는 이름을 글로 세지 못한다.
  if (short === name) return name;
  return (
    <>
      <span aria-hidden='true'>{short}</span>
      <span className='sr-only'>{name}</span>
    </>
  );
}
