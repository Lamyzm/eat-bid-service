/** @module 책임: WXT sidepanel 진입점으로, 크롬 API를 panel 칸에 넘겨 패널을 띄우기만 한다. */
import { browserPanelPorts, type PanelBrowserHost } from '../../panel/browser-ports';
import { startPanel } from '../../panel/controller';
import '../../panel/panel.css';

const root = document.querySelector('#app');
// 클립보드는 누를 때마다 찾는다. 패널 문서가 그 순간 가진 것을 쓴다.
const clipboard = { writeText: (text: string) => navigator.clipboard.writeText(text) };
if (root !== null) startPanel(root, browserPanelPorts(browser as unknown as PanelBrowserHost, document, clipboard));
