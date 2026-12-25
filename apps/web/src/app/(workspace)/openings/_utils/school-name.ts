/** @module 책임: 그림의 좁은 자리에 쓰는 학교 이름을 정한다(`가온중학교` → `가온중`). 온 이름은 이름표와 정보 줄이 보인다. */
const SHORT_KINDS = [
  ['여자중학교', '여중'],
  ['여자고등학교', '여고'],
  ['초등학교', '초'],
  ['중학교', '중'],
  ['고등학교', '고']
] as const;

/** 줄 아래에 이웃 이름과 나란히 설 수 있는 글자 수다. */
const MAX_LENGTH = 9;

export function shortSchoolName(name: string): string {
  const short = SHORT_KINDS.reduce((text, [full, kind]) => text.replace(full, kind), name);
  return cutName(short, MAX_LENGTH);
}

export function cutName(name: string, length: number): string {
  return name.length > length ? `${name.slice(0, length)}…` : name;
}
