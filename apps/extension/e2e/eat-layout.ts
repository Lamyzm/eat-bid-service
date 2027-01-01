/**
 * @module 책임: 가짜 eaT 공고 화면에 진짜 eaT 공고 상세의 배치(머리와 왼쪽 메뉴의 크기, 안쪽 스크롤, 입찰 칸들의 자리)를 입혀, eaT 위에 그린 단추가
 * 무엇을 가리는지 e2e가 잴 수 있게 한다.
 */
import type { Page } from '@playwright/test';

/** 상세 본문의 높이다. 입찰 칸은 이 긴 본문의 끝에 있어 작업 영역을 내려야 보인다. */
const BODY_HEIGHT = 5050;

/**
 * 본문 왼쪽 위를 0으로 한 자리(px)다. 창 탭 줄의 높이와 본문 좌우 여백은 진짜 화면에서 재지 못해 어림한 값이다. 동의 칸의 너비는 진짜 동의 칸 가운데
 * 가장 넓은 것에 맞췄다.
 */
const CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; font: 14px/1.5 'Malgun Gothic', sans-serif; color: #333; background: #fff; }
header { position: fixed; inset: 0 0 auto 0; height: 70px; background: #eef1f4; border-bottom: 1px solid #cfd6dd; }
header > div, [data-testid=practice-banner], [data-testid=fake-agreements] legend { display: none; }
main { position: fixed; inset: 106px 0 0 40px; overflow: auto; background: #fff; }
[data-testid=fake-detail] { position: relative; height: ${BODY_HEIGHT}px; min-width: 1140px; margin: 0 20px; }
[data-testid=fake-detail] > div:first-child { position: absolute; top: 455px; left: 0; }
[data-testid=fake-amount-row] { position: absolute; top: 4208px; left: 0; right: 0; display: flex; align-items: center; height: 31px; border: 1px solid #d5dbe1; }
[data-testid=fake-amount-row] label { width: 176px; }
[data-testid=fake-amount] { width: 155px; height: 25px; margin-left: 2px; text-align: right; }
[data-testid=fake-bid-rate] { margin-left: 25px; }
[data-testid=fake-agreements] { position: absolute; top: 4727px; left: 0; right: 0; height: 230px; margin: 0; padding: 20px 0; border: 0; }
[data-testid=fake-agreements] label { display: block; width: 544px; height: 50px; }
[data-testid=fake-bid-button] { position: absolute; top: 4975px; right: 81px; width: 120px; height: 25px; }
.eat-number { position: absolute; top: 4238px; width: 60px; height: 31px; border: 1px solid #d5dbe1; text-align: center; line-height: 29px; }
.eat-back { position: absolute; top: 4975px; right: 0; width: 76px; height: 25px; }
.eat-rail { position: fixed; top: 70px; bottom: 0; left: 0; width: 40px; background: #5b6b7b; }
`;

/** 가려지면 투찰을 그르칠 수 있는 칸과 단추다. */
const GUARDED = '[data-testid=fake-amount], [data-testid=fake-bid-rate], [data-testid=fake-bid-button], [data-testid=fake-agreements] label, .eat-number, .eat-back';

export async function wearEatLayout(page: Page): Promise<void> {
  await page.addStyleTag({ content: CSS });
  await page.getByTestId('fake-detail').evaluate((detail) => {
    for (let number = 1; number <= 15; number += 1) {
      const cell = Object.assign(document.createElement('span'), { className: 'eat-number', textContent: String(number) });
      cell.style.left = `${175 + (number - 1) * 59}px`;
      detail.append(cell);
    }
    detail.append(Object.assign(document.createElement('button'), { className: 'eat-back', type: 'button', textContent: '목록보기' }));
    document.body.append(Object.assign(document.createElement('div'), { className: 'eat-rail' }));
  });
}

/** 작업 영역을 맨 위에서 맨 아래까지 내리는 동안 `cover` 상자에 한 번이라도 가려지는 칸들의 이름이다. */
export async function coveredWhileScrolling(page: Page, cover: { x: number; y: number; width: number; height: number }): Promise<string[]> {
  return page.evaluate(({ cover, guarded }) => {
    const area = document.querySelector('main');
    if (area === null) throw new Error('작업 영역이 없습니다');
    area.scrollTop = 0;
    const travel = area.scrollHeight - area.clientHeight;
    const view = area.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>(guarded)].filter((node) => {
      const box = node.getBoundingClientRect();
      const top = Math.max(view.top, box.top - travel);
      const bottom = Math.min(view.bottom, box.bottom);
      return box.right > cover.x && box.left < cover.x + cover.width && bottom > cover.y && top < cover.y + cover.height;
    }).map((node) => node.dataset.testid ?? `${node.className} ${node.textContent ?? ''}`);
  }, { cover, guarded: GUARDED });
}
