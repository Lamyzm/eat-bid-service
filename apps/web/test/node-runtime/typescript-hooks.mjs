/**
 * @module 책임: 운영 runtime인 Node가 Web transport의 TypeScript 원본을 bundler 없이 그대로 읽게, 확장자 없는 상대 import·
 * tsconfig의 `@/` 별칭과 CommonJS로 선언된 workspace 패키지의 `.ts` 원본을 ESM TypeScript로 풀어 주는 module hook을 등록한다.
 */
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CANDIDATE_SUFFIXES = ['.ts', '.tsx', '/index.ts'];

/**
 * tsconfig `paths`의 `@/*` → `./src/*`와 같은 자리다. transport가 정책 값(`@/shared/lib/time-policy`)을 별칭으로 부르므로
 * Node에서도 같은 파일로 풀어야 운영과 같은 모듈을 시험한다. `../../`로 바꾸는 길은 import 깊이 검사(ADR 0047)가 막는다.
 */
const SOURCE_ROOT = new URL('../../src/', import.meta.url);

function aliasTarget(specifier) {
  return specifier.startsWith('@/') ? new URL(specifier.slice(2), SOURCE_ROOT).href : undefined;
}

function isRelativeOrAbsolute(specifier) {
  return (
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier.startsWith('/') ||
    specifier.startsWith('file:')
  );
}

registerHooks({
  // bundler 해석(moduleResolution: bundler)은 확장자 없는 상대 import를 허용하고 Node는 허용하지 않는다. 그 차이만 메운다.
  resolve(specifier, context, nextResolve) {
    const aliased = aliasTarget(specifier);
    const target = aliased ?? specifier;
    try {
      return nextResolve(target, context);
    } catch (error) {
      if (error?.code !== 'ERR_MODULE_NOT_FOUND' && error?.code !== 'ERR_UNSUPPORTED_DIR_IMPORT')
        throw error;
      if ((aliased === undefined && !isRelativeOrAbsolute(specifier)) || !context.parentURL)
        throw error;
      const base = fileURLToPath(new URL(target, context.parentURL));
      for (const suffix of CANDIDATE_SUFFIXES) {
        const candidate = `${base}${suffix}`;
        if (existsSync(candidate) && statSync(candidate).isFile())
          return nextResolve(pathToFileURL(candidate).href, context);
      }
      throw error;
    }
  },
  // `@eatbid/contracts`는 package.json이 commonjs라 Node가 그 `.ts` 원본을 CommonJS로 읽으려 한다. 원본은 ESM 문법이다.
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (url.endsWith('.ts') && result.format === 'commonjs-typescript')
      return { ...result, format: 'module-typescript' };
    return result;
  }
});
