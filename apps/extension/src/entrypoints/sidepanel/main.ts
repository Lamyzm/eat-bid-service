/** @module 책임: WXT sidepanel 진입점으로, 크롬 API를 panel 칸에 넘겨 패널을 띄우기만 한다. */
import { browserPanelPorts, type PanelBrowserHost } from '../../panel/browser-ports';
import { startPanel } from '../../panel/controller';
import '../../panel/panel.css';

const root = document.querySelector('#app');
if (root !== null) startPanel(root, browserPanelPorts(browser as unknown as PanelBrowserHost, document));
