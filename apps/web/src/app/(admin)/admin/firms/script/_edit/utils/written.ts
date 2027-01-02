/** @module 책임: 대본의 빈 칸을 저장하기 전에 알아챈다. 띄어쓰기만 적은 칸도 빈 칸이다(#1693). */

export function written(message: string) {
  return ({ value }: { readonly value: string }) => (value.trim() === '' ? message : undefined);
}
