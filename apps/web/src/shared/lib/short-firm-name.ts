/**
 * @module 책임: 좁은 칸에 보일 업체 이름을 정한다 — 앞뒤의 법인 꼴을 떼어 이름의 몸만 보이게 한다. 사업장 10곳이 모두 `농업회사법인 주식회사 …`로 잘리면
 * 어느 사업장인지 알 수 없다. 온 이름은 부르는 쪽이 낭독과 상세에 둔다.
 */
const CORPORATE = '(?:농업회사법인|영농조합법인|주식회사|유한회사|\\(주\\)|\\(유\\)|㈜)';
const AROUND = new RegExp(`^(?:\\s*${CORPORATE})+|(?:${CORPORATE}\\s*)+$`, 'gu');

export function shortFirmName(name: string): string {
  const short = name.replace(AROUND, '').trim();
  return short === '' ? name : short;
}
