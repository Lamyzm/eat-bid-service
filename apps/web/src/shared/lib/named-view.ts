/**
 * @module 책임: 주소의 `#` 이름이 고르는 칸을, 브라우저가 HTML을 다 읽어 `:target`을 맞추기 전에도 알아보게 표지를 단다(root layout, #1596).
 */

/**
 * 크롬은 HTML을 끝까지 읽은 뒤에야 `:target`을 맞춘다. 그 전에 첫 그림이 나오면 첫 칸이 먼저 보였다가 주소의 칸으로 바뀌고, 그 아래가 밀린다.
 * 그래서 이름이 같은 칸이 문서에 들어오는 순간, 곧 그 칸과 그 아래가 그려지기 전에 표지(`data-named`)를 단다. 스스로 고르는 칸이라고 밝힌 요소
 * (`data-named-view`)에만 달아 다른 화면에는 아무 일도 하지 않는다. 표지를 보고 고르는 것은 그 칸의 CSS다(도움말의 옛 링크는 `moved-help.css`).
 *
 * React가 붙기 전에 다른 링크를 누르면 주소의 이름이 바뀌므로 그때 표지를 뗀다.
 */
export const NAMED_VIEW_SCRIPT =
  "try{var n=decodeURIComponent(location.hash.slice(1));if(n){var o=new MutationObserver(function(){var e=document.getElementById(n);if(!e)return;o.disconnect();if(!e.hasAttribute('data-named-view'))return;e.setAttribute('data-named','');addEventListener('hashchange',function(){e.removeAttribute('data-named')},{once:true})});o.observe(document,{childList:true,subtree:true});addEventListener('DOMContentLoaded',function(){o.disconnect()},{once:true})}}catch(_){}";
