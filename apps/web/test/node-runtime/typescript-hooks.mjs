/**
 * @module 책임: 운영 runtime인 Node가 Web transport의 TypeScript 원본을 bundler 없이 그대로 읽게, 확장자 없는 상대 import와
 * CommonJS로 선언된 workspace 패키지의 `.ts` 원본을 ESM TypeScript로 풀어 주는 module hook을 등록한다.
 */
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CANDIDATE_SUFFIXES = ['.ts', '.tsx', '/index.ts'];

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
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error?.code !== 'ERR_MODULE_NOT_FOUND' && error?.code !== 'ERR_UNSUPPORTED_DIR_IMPORT')
        throw error;
      if (!isRelativeOrAbsolute(specifier) || !context.parentURL) throw error;
      const base = fileURLToPath(new URL(specifier, context.parentURL));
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
