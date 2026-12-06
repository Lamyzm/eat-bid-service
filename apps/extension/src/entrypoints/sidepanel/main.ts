/** @module 책임: WXT sidepanel 진입점으로, 패널 화면을 panel 칸에서 그려 붙이기만 한다. */
import { renderPanel } from '../../panel/render';

const root = document.querySelector('#app');
if (root !== null) renderPanel(root);
