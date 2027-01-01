/**
 * 사용 설명서의 인수 기준을 브라우저로 본다(#1633): 로그인 없이 열리고, 번호를 누르면 그 그림으로 가고, 움직이는 그림은 한 번에 하나만 단추를 정확히
 * 누르며, 사진은 크게 볼 수 있다.
 */
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const PHONE = { width: 390, height: 844 } as const;
const LAPTOP = { width: 1366, height: 768 } as const;
const STEP_COUNT = 13;
/** 움직이는 그림이 첫 단추를 누르는 때다(`scene-scripts.ts`의 PRESS). 2번은 번호를 다 적은 뒤의 `사업장 추가`를 본다. */
const PRESSED_AT: Readonly<Record<string, number>> = { business: 5250 };
const FIRST_PRESS = 2050;

const stepOf = (page: Page, no: number) => page.locator(`[id="${no}"]`);
const sceneOf = (page: Page, no: number) => stepOf(page, no).locator('[data-slot="manual-scene"]');
const movingNumbers = (page: Page) =>
  page
    .locator('[data-slot="manual-scene"][data-phase="play"]')
    .evaluateAll((scenes) => scenes.map((scene) => scene.closest('article')?.id));

async function openGuide(
  page: Page,
  size: { readonly width: number; readonly height: number },
  hash = ''
) {
  await page.setViewportSize(size);
  await page.goto(`/guide${hash}`);
  await page.waitForLoadState('networkidle');
}

test('로그인 없이 열리고 번호 열셋이 저마다 그 그림으로 간다', async ({ page }) => {
  await openGuide(page, LAPTOP);
  await expect(page.getByRole('heading', { level: 1, name: '사용 설명서' })).toBeVisible();
  const numbers = page
    .getByRole('navigation', { name: '사진 번호' })
    .getByRole('link', { name: /^\d+번$/ });
  await expect(numbers).toHaveCount(STEP_COUNT);
  for (const no of [STEP_COUNT, 5, 9]) {
    const link = numbers.nth(no - 1);
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'true');
    await expect(stepOf(page, no).getByRole('heading', { level: 4 })).toBeInViewport({ ratio: 1 });
  }
});

for (const width of [390, 768, 1024, 1366, 1920, 2560]) {
  test(`${width}px에서 끝까지 내려도 넘치거나 밀리지 않고 사진 비율이 맞다`, async ({ page }) => {
    await page.addInitScript(() => {
      const target = window as unknown as { eatbidShift: number };
      target.eatbidShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[])
          if (!entry.hadRecentInput) target.eatbidShift += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    // 글꼴을 처음 받는 방문에서 줄이 다시 접히는 밀림은 #1659가 따로 본다. 여기서는 글꼴을 받아 둔 뒤 그림과 사진이 미는지만 잰다.
    await openGuide(page, { width, height: 900 });
    await openGuide(page, { width, height: 900 });
    for (let no = 1; no <= STEP_COUNT; no += 1)
      await stepOf(page, no).evaluate((step) => step.scrollIntoView({ block: 'center' }));
    await expect
      .poll(() =>
        page
          .locator('[data-slot="manual"] img')
          .evaluateAll((images) =>
            images.every((image) => (image as HTMLImageElement).naturalWidth > 0)
          )
      )
      .toBe(true);
    const measured = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      shift: (window as unknown as { eatbidShift: number }).eatbidShift,
      bent: [...document.querySelectorAll<HTMLImageElement>('[data-slot="manual"] img')]
        .filter((image) => {
          const drawn = image.offsetWidth / image.offsetHeight;
          const made = image.naturalWidth / image.naturalHeight;
          return Math.abs(drawn / made - 1) > 0.012;
        })
        .map((image) => image.src)
    }));
    test
      .info()
      .annotations.push({ type: '측정', description: `${width}px ${JSON.stringify(measured)}` });
    expect(measured.overflow).toBeLessThanOrEqual(0);
    expect(measured.shift).toBeLessThan(0.01);
    expect(measured.bent).toEqual([]);
  });
}

test('번호가 붙은 주소로 열면 그 번호가 켜지고 그 그림이 먼저 움직인다', async ({ page }) => {
  for (const no of [4, STEP_COUNT]) {
    await openGuide(page, LAPTOP, `#${no}`);
    await expect(
      page.getByRole('navigation', { name: '사진 번호' }).locator('[aria-current="true"]')
    ).toHaveText(`${no}`);
    await expect.poll(() => movingNumbers(page)).toEqual(no === 4 ? ['4'] : []);
    await page.goto('about:blank');
  }
});

for (const size of [PHONE, LAPTOP]) {
  test(`${size.width}px에서 맨 아래와 맨 위를 한 번에 오가도 그쪽 끝 번호가 켜진다`, async ({
    page
  }) => {
    await openGuide(page, size);
    const lit = page
      .getByRole('navigation', { name: '사진 번호' })
      .locator('[aria-current="true"]');
    await page.keyboard.press('End');
    await expect(lit).toHaveText(`${STEP_COUNT}`);
    await page.keyboard.press('Home');
    await expect(lit).toHaveText('1');
  });
}

for (const size of [PHONE, LAPTOP]) {
  test(`${size.width}px에서 움직이는 그림 여섯이 누르는 순간 커서가 그 단추 위에 있다`, async ({
    page
  }) => {
    await openGuide(page, size);
    for (const no of [1, 2, 3, 4, 5, 6]) {
      await sceneOf(page, no).evaluate((scene) => scene.scrollIntoView({ block: 'center' }));
      await expect.poll(() => movingNumbers(page)).toHaveLength(1);
      const inside = await sceneOf(page, no).evaluate(
        (scene, { times, first }) => {
          const at = times[(scene as HTMLElement).dataset.scene ?? ''] ?? first;
          for (const run of scene.getAnimations({ subtree: true })) {
            run.pause();
            run.currentTime = at;
          }
          const tip = scene.querySelector('[data-part="cursor"]')?.getBoundingClientRect();
          const marks = [...scene.querySelectorAll('[data-slot="manual-mark"]')];
          return marks.some((mark) => {
            const box = mark.getBoundingClientRect();
            return (
              tip !== undefined &&
              tip.left > box.left &&
              tip.left < box.right &&
              tip.top > box.top &&
              tip.top < box.bottom
            );
          });
        },
        { times: PRESSED_AT, first: FIRST_PRESS }
      );
      expect([no, inside]).toEqual([no, true]);
    }
  });
}

test('휴대폰에서 웹 스토어와 확인 창의 누를 단추 글자가 16px보다 작지 않다', async ({ page }) => {
  await openGuide(page, PHONE);
  // 사진 폭에 대한 단추 글자 크기다. 사진을 바꾸면 함께 잰다.
  for (const [no, letter] of [
    [3, 42.5 / 1200],
    [4, 41.5 / 892]
  ] as const) {
    const width = await stepOf(page, no)
      .locator('[data-slot="scene-page"] > img')
      .evaluate((image) => image.getBoundingClientRect().width);
    expect([no, width * letter >= 16]).toEqual([no, true]);
  }
});

test('멈춤을 누르면 그대로 서 있고 다른 그림으로 내려가도 재생을 누르기 전에는 움직이지 않는다', async ({
  page
}) => {
  await openGuide(page, PHONE, '#3');
  await page.getByRole('button', { name: '3번 그림 멈춤' }).click();
  await expect(page.getByRole('button', { name: '3번 그림 재생' })).toHaveText('재생');
  expect(await movingNumbers(page)).toEqual([]);
  await sceneOf(page, 5).evaluate((scene) => scene.scrollIntoView({ block: 'center' }));
  await expect(sceneOf(page, 5)).toBeInViewport({ ratio: 0.9 });
  expect(await movingNumbers(page)).toEqual([]);
  await page.getByRole('button', { name: '5번 그림 재생' }).click();
  await expect.poll(() => movingNumbers(page)).toEqual(['5']);
});

test('휴대폰에서는 떠 있는 사진 번호로 어디서든 다른 그림으로 간다', async ({ page }) => {
  await openGuide(page, PHONE, '#5');
  const fifth = stepOf(page, 5).getByRole('heading', { level: 4 });
  await expect(fifth).toBeInViewport({ ratio: 1 });
  const sheet = page.getByRole('dialog', { name: '사진 번호' });
  await page.getByRole('button', { name: '사진 번호 5' }).click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/guide#5$/);
  await expect(fifth).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: '사진 번호 5' }).click();
  await sheet.getByRole('link', { name: '12번' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(stepOf(page, 12).getByRole('heading', { level: 4 })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '사진 번호 12' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/guide#5$/);
  await expect(fifth).toBeInViewport({ ratio: 1 });
});

test('5번 주소로 열고 아래로 내려가 사진을 보다가 닫아도 5번으로 돌아가지 않는다', async ({
  page
}) => {
  await openGuide(page, PHONE, '#5');
  const opener = page.getByRole('button', { name: '11번 사진 크게 보기' });
  const viewer = page.getByRole('dialog');
  for (const close of [
    () => viewer.getByRole('button', { name: '닫기' }).click(),
    () => page.keyboard.press('Escape'),
    () => page.goBack()
  ]) {
    await opener.click();
    await expect(viewer).toBeVisible();
    await close();
    await expect(viewer).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(opener).toBeInViewport({ ratio: 0.9 });
  }
});

test('휴대폰에서 더 크게 본 사진은 왼쪽 끝까지 밀어 볼 수 있다', async ({ page }) => {
  await openGuide(page, PHONE, '#9');
  for (const no of [9, 11]) {
    await page.getByRole('button', { name: `${no}번 사진 크게 보기` }).click();
    await page.getByRole('button', { name: '더 크게' }).click();
    const room = page.locator('[data-slot="viewer-room"]');
    await expect(room).toHaveAttribute('data-larger', '');
    const edge = await room.evaluate((box) => {
      box.scrollLeft = 0;
      const image = box.querySelector('img');
      return (image?.getBoundingClientRect().left ?? NaN) - box.getBoundingClientRect().left;
    });
    expect([no, Math.round(edge)]).toEqual([no, 0]);
    await page.getByRole('button', { name: '닫기' }).click();
  }
});

for (const size of [PHONE, LAPTOP]) {
  test(`${size.width}px에서 사진을 크게 보고 넘긴 다음 뒤로 가기로 닫으면 읽던 자리다`, async ({
    page
  }) => {
    await openGuide(page, size, '#11');
    const opener = page.getByRole('button', { name: '11번 사진 크게 보기' });
    await opener.click();
    const viewer = page.getByRole('dialog');
    await expect(viewer.getByRole('heading', { name: 'eaT에서 열기를 눌러요' })).toBeVisible();
    await viewer.getByRole('button', { name: '더 크게' }).click();
    await expect(viewer.locator('[data-slot="manual-mark"]')).toBeInViewport({ ratio: 1 });
    await viewer.getByRole('button', { name: '다음' }).click();
    await expect(viewer.getByRole('heading', { name: '넣은 공고를 눌러요' })).toBeVisible();
    await page.goBack();
    await expect(viewer).toHaveCount(0);
    await expect(page).toHaveURL(/\/guide#11$/);
    await expect(opener).toBeFocused();
    await opener.click();
    await viewer.getByRole('button', { name: '닫기' }).click();
    await expect(viewer).toHaveCount(0);
    await expect(page).toHaveURL(/\/guide#11$/);
  });
}

test('확장 설치의 마지막 단계에서 사용 설명서로 간다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/extension');
  await page.waitForLoadState('networkidle');
  await page
    .getByRole('navigation', { name: '설치 단계' })
    .getByRole('button', { name: '6번' })
    .click();
  await page.getByRole('link', { name: '사용 설명서 보기' }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '사용 설명서' })).toBeVisible();
});

test('주소를 보내면 뜨는 그림과 글이 그 화면 것이고 그림은 1200×630이다', async ({ page }) => {
  for (const [path, title, image] of [
    ['/guide', '사용 설명서 | eatbid', '/share/guide.png'],
    ['/extension', '확장 설치 | eatbid', '/share/extension.png']
  ] as const) {
    await page.goto(path);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      `https://eatbid.net${image}`
    );
    const size = await page.evaluate(async (source) => {
      const picture = new Image();
      picture.src = source;
      await picture.decode();
      return [picture.naturalWidth, picture.naturalHeight];
    }, image);
    expect(size).toEqual([1200, 630]);
  }
});
