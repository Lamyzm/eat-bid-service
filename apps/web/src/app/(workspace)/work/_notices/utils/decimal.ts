/** @module 책임: 음수가 아닌 십진 글을 `number`로 바꾸지 않고 견준다. 값(%)의 끝자리가 부동소수점에서 뒤바뀌지 않게 한다. */
export function compareDecimalText(left: string, right: string): number {
  const [leftWhole = '', leftPart = ''] = left.split('.');
  const [rightWhole = '', rightPart = ''] = right.split('.');
  const places = Math.max(leftPart.length, rightPart.length);
  const a = BigInt(leftWhole + leftPart.padEnd(places, '0'));
  const b = BigInt(rightWhole + rightPart.padEnd(places, '0'));
  return a === b ? 0 : a < b ? -1 : 1;
}
