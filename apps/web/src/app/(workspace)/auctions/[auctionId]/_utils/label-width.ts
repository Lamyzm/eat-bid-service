/** @module 책임: 그림 안 이름표의 폭을 글자 수로 어림하고, 자리를 넘는 이름의 끝을 줄인다. SVG 글은 줄임표를 스스로 붙이지 않는다. */
/** 이름표 한 글자의 어림 폭이다. 글자 단 14px에 굵기를 더해 넉넉히 잡고, 영문과 빈칸은 한글의 절반 남짓으로 본다. */
const LETTER = 13.5;
const NARROW_LETTER = 8;

export function nameWidth(name: string): number {
  return Array.from(name).reduce(
    (width, letter) => width + (letter.charCodeAt(0) < 128 ? NARROW_LETTER : LETTER),
    0
  );
}

export function clipName(name: string, width: number): string {
  if (nameWidth(name) <= width) return name;
  const letters = Array.from(name);
  while (letters.length > 1 && nameWidth(letters.join('')) + NARROW_LETTER > width) letters.pop();
  return `${letters.join('').trim()}…`;
}
