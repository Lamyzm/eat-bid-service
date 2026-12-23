/**
 * @module 책임: 셸 명령 글을 실제로 실행되는 단순 명령들의 낱말로 나눈다(#1283). 따옴표·heredoc·주석·리다이렉션을 구분해
 * 메모나 커밋 메시지에 적힌 명령 이름을 실행으로 읽지 않게 한다.
 *
 * 셸 문법을 다 구현하지 않는다. 무거운 명령처럼 잘못 막는 쪽이 더 아픈 판정에만 쓴다. 배포와 운영을 막는 판정
 * (production-push·ops-command)은 놓치는 쪽이 더 아파서 일부러 거칠게 자르므로 이것으로 바꾸지 않는다.
 */
import { withoutHeredocBodies } from './cd-compound.mjs';

/** `$(`의 짝이 되는 `)` 자리다. 안쪽의 따옴표와 괄호를 건너뛴다. 짝이 없으면 끝까지다. */
function substitutionEnd(text, start) {
  let depth = 1;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\\') index += 1;
    else if (char === "'") {
      const close = text.indexOf("'", index + 1);
      if (close < 0) return text.length;
      index = close;
    } else if (char === '(') depth += 1;
    else if (char === ')' && (depth -= 1) === 0) return index;
  }
  return text.length;
}

/**
 * 단순 명령마다 낱말과 그 낱말이 원문(heredoc 본문을 뺀 글)에서 시작하는 자리를 돌려준다.
 * 명령 치환 `$(…)`과 백틱 안의 명령도 따로 센다. 그 자리의 시작은 -1이다(고쳐 쓸 글을 만들지 않는다).
 * @param {string} command 셸 명령 글
 * @returns {{ source: string, commands: { words: string[], starts: number[], end: number }[] }}
 */
export function shellCommands(command) {
  const source = withoutHeredocBodies(command);
  const commands = [];
  const nested = [];
  let words = [];
  let starts = [];
  let word = null;
  let wordStart = 0;
  let redirect = false;

  const begin = (index) => {
    if (word === null) {
      word = '';
      wordStart = index;
    }
  };
  const endWord = () => {
    if (word === null) return;
    // 리다이렉션의 대상 파일은 인자가 아니다. `2>&1`의 `2`처럼 앞에 붙은 번호는 `>`를 만날 때 버린다.
    if (redirect) redirect = false;
    else {
      words.push(word);
      starts.push(wordStart);
    }
    word = null;
  };
  const endCommand = (index) => {
    endWord();
    redirect = false;
    if (words.length > 0) commands.push({ words, starts, end: index });
    words = [];
    starts = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === "'") {
      begin(index);
      const close = source.indexOf("'", index + 1);
      const end = close < 0 ? source.length : close;
      word += source.slice(index + 1, end);
      index = end;
    } else if (char === '"') {
      begin(index);
      for (index += 1; index < source.length && source[index] !== '"'; index += 1) {
        if (source[index] === '\\' && /["\\$`]/.test(source[index + 1] ?? '')) index += 1;
        else if (source.startsWith('$(', index)) {
          const end = substitutionEnd(source, index + 2);
          nested.push(source.slice(index + 2, end));
          word += source.slice(index, end + 1);
          index = end;
          continue;
        }
        word += source[index];
      }
    } else if (source.startsWith('$(', index)) {
      begin(index);
      const end = substitutionEnd(source, index + 2);
      nested.push(source.slice(index + 2, end));
      word += source.slice(index, end + 1);
      index = end;
    } else if (char === '\\' && /[\s"'\\$&|;()<>`#*?]/.test(source[index + 1] ?? '')) {
      // Windows 경로의 `\`는 뒤에 보통 글자가 와서 여기 오지 않는다. 줄 끝의 `\`는 줄을 잇는다.
      index += 1;
      if (source[index] !== '\n') {
        begin(index - 1);
        word += source[index];
      }
    } else if (char === '#' && word === null) {
      const newline = source.indexOf('\n', index);
      index = (newline < 0 ? source.length : newline) - 1;
    } else if (char === '>' || char === '<') {
      if (word !== null && /^\d+$/.test(word)) word = null;
      endWord();
      while (/[<>&|]/.test(source[index + 1] ?? '')) index += 1;
      redirect = true;
    } else if (/[;&|\n(){}`]/.test(char)) {
      // `src/{a,b}`와 `foo(bar)`처럼 낱말 가운데 있는 괄호는 낱말의 글자다. `&>`는 리다이렉션이다.
      if (char === '&' && source[index + 1] === '>') continue;
      if (/[(){}]/.test(char) && word !== null && char !== ')') word += char;
      else if (char === '}' && word !== null) word += char;
      else if (char === ')' && word !== null && word.includes('(')) word += char;
      else endCommand(index);
    } else if (/\s/.test(char)) endWord();
    else {
      begin(index);
      word += char;
    }
  }
  endCommand(source.length);

  for (const inner of nested) {
    for (const { words: list } of shellCommands(inner).commands) commands.push({ words: list, starts: list.map(() => -1), end: -1 });
  }
  return { source, commands };
}
