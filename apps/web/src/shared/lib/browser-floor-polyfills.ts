/**
 * @module 책임: 지원 브라우저 하한(Windows 8의 마지막 Chrome 109)에 없는 ECMAScript 내장 API를 앱 코드보다 먼저 메우는
 * 목록을 소유한다. 하한과 tsconfig `lib`(ES2023)을 바꿀 때 함께 바뀐다(#1105).
 */

// Chrome 109는 ES2023 가운데 change-array-by-copy(toSorted·toReversed·toSpliced·with)만 모른다(Chrome 110에서 들어옴).
// tsconfig `lib`을 ES2023으로 묶어 그보다 새 내장 API는 typecheck에서 막으므로, 여기서 메우는 것은 이 네 메서드뿐이다.
// core-js 개별 모듈은 이미 있는 브라우저에서는 아무것도 바꾸지 않고, 없을 때만 표준 동작을 prototype에 넣는다.
import 'core-js/modules/es.array.to-reversed.js';
import 'core-js/modules/es.array.to-sorted.js';
import 'core-js/modules/es.array.to-spliced.js';
import 'core-js/modules/es.array.with.js';
import 'core-js/modules/es.typed-array.to-reversed.js';
import 'core-js/modules/es.typed-array.to-sorted.js';
import 'core-js/modules/es.typed-array.with.js';
