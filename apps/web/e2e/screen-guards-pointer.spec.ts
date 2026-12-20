/**
 * @module 책임: 핵심 화면의 누를 수 있는 것(단추·링크·라디오·탭·메뉴 항목·`*-trigger`)이 손 모양 커서를 갖고, 마우스를 올리면·키보드로
 * 닿으면 모양이 바뀌는지 프로덕션 build에서 잰다(#1166). 운영에서 `공고별 점 / 내 값과 낙찰 값` 분절 단추가 `cursor:auto`였다 — 다 뜬
 * 화면 사진으로는 보이지 않는 결함이라 계산된 스타일로 본다.
 *
 * 꼴이 같은 것(태그·역할·data-slot·클래스가 같은 것)은 한 번만 잰다. 사업장 12곳 × 공고 줄의 같은 단추를 하나하나 재면 시험이
 * 끝나지 않고, 결함은 꼴에 있지 개수에 있지 않다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  compareWithBaseline,
  describeComparison,
  guardKeyText,
  readScreenGuardBaseline,
  recordFound,
  type ScreenGuardRule
} from './support/screen-guard-baseline';
import { GUARD_SCREENS, forwardApi, waitForScreenSettled } from './support/screen-guard-screens';

const baseline = readScreenGuardBaseline();

test.beforeEach(async ({ context }) => {
  await forwardApi(context, String(test.info().config.metadata.fixtureOrigin));
});

/** 누를 수 있는 것의 선택자다. shadcn 부품은 모두 이 가운데 하나로 그려진다. */
const PRESSABLE =
  'button, a[href], summary, [role="button"], [role="link"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="checkbox"], [role="switch"], [data-slot$="trigger"]';
/** 한 화면에서 hover·초점을 재는 꼴 수의 상한이다. 넘으면 앞에서부터 잰다(화면이 길어도 시험 시간이 묶인다). */
const MAX_SHAPES = 48;
const SETTLE_MILLISECONDS = 260;

type Candidate = {
  readonly index: number;
  readonly label: string;
  readonly name: string;
  readonly slot: boolean;
  readonly cursor: string;
};

/** 화면에서 보이고 켜진 누를 것을 모아 꼴마다 하나씩 고른다. 숨은 글(sr-only)·꺼진 것·inert 안은 사람이 누를 수 없으니 뺀다. */
async function collectCandidates(page: Page): Promise<readonly Candidate[]> {
  return page.evaluate(
    ({ selector, max }) => {
      const nodes = [...document.querySelectorAll<HTMLElement>(selector)];
      const shapes = new Map<
        string,
        { index: number; label: string; name: string; slot: boolean; cursor: string }
      >();
      nodes.forEach((node, index) => {
        if (node.closest('[inert], [aria-hidden="true"]')) return;
        if ((node as HTMLButtonElement).disabled || node.getAttribute('aria-disabled') === 'true')
          return;
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        if (
          rect.width < 4 ||
          rect.height < 4 ||
          style.visibility === 'hidden' ||
          style.display === 'none'
        )
          return;
        if (Number(style.opacity) === 0) return;
        const role = node.getAttribute('role') ?? '';
        const slot = node.getAttribute('data-slot') ?? '';
        const shape = `${node.tagName}|${role}|${slot}|${node.getAttribute('class') ?? ''}`;
        if (shapes.has(shape)) return;
        const name = (node.getAttribute('aria-label') ?? node.textContent ?? '').trim();
        const label = `${node.tagName.toLowerCase()}${role ? `[role=${role}]` : ''}${slot ? `[${slot}]` : ''}`;
        shapes.set(shape, { index, label, name, slot: slot !== '', cursor: style.cursor });
      });
      return [...shapes.values()].slice(0, max);
    },
    { selector: PRESSABLE, max: MAX_SHAPES }
  );
}

/** 그 요소와 안쪽 몇 단의 칠·선·그림자·밑줄·투명도를 한 글로 모은다. 상태가 자식(group-hover)에 걸린 부품도 잡는다. */
async function paintSignature(page: Page, index: number): Promise<string> {
  return page.evaluate(
    ({ selector, index: at }) => {
      const node = document.querySelectorAll<HTMLElement>(selector)[at];
      if (node === undefined) return '';
      const props = [
        'background-color',
        'color',
        'border-top-color',
        'border-bottom-color',
        'box-shadow',
        'outline-style',
        'outline-color',
        'text-decoration-line',
        'opacity',
        'filter'
      ];
      const parts: string[] = [];
      const visit = (element: Element, depth: number) => {
        const style = getComputedStyle(element);
        parts.push(props.map((prop) => style.getPropertyValue(prop)).join(';'));
        if (depth < 2)
          for (const child of [...element.children].slice(0, 8)) visit(child, depth + 1);
      };
      visit(node, 0);
      return parts.join('|');
    },
    { selector: PRESSABLE, index }
  );
}

/** 요소를 화면 안으로 옮기고 그 가운데가 다른 칸에 가려지지 않았는지 본다. 가려졌으면 마우스로 잴 수 없다. */
async function reachableCenter(
  page: Page,
  index: number
): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    ({ selector, index: at }) => {
      const node = document.querySelectorAll<HTMLElement>(selector)[at];
      if (node === undefined) return null;
      node.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = node.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const top = document.elementFromPoint(x, y);
      return top !== null && (top === node || node.contains(top)) ? { x, y } : null;
    },
    { selector: PRESSABLE, index }
  );
}

for (const screen of GUARD_SCREENS) {
  test(`${screen.name} 화면의 누를 것은 손 모양 커서와 hover·키보드 초점 상태를 갖는다`, async ({
    page
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(screen.path);
    await waitForScreenSettled(page);
    const candidates = await collectCandidates(page);
    expect(
      candidates.length,
      `${screen.path}에서 누를 것을 하나도 찾지 못했습니다`
    ).toBeGreaterThan(0);

    const found: Record<ScreenGuardRule, string[]> = {
      'pointer-cursor': [],
      'pointer-hover': [],
      'pointer-focus-visible': [],
      'shift-navigation': [],
      'shift-selection': [],
      'interaction-long-task': []
    };
    const scope = `${screen.path}|`;
    let focusChecked = 0;
    for (const candidate of candidates) {
      // shadcn 부품(data-slot 있음)의 상태는 부품이 정하므로 열쇠는 화면과 부품뿐이다 — 화면 글을 바꿔도 같은 결함이 새 위반으로
      // 바뀌지 않는다(#1168이 툴팁 글을 바꾸자 글로 맨 열쇠가 새 위반·사라진 열쇠로 갈렸다). 손 요소만 이름으로 가른다.
      const key = candidate.slot
        ? `${scope}${candidate.label}`
        : `${scope}${candidate.label} "${guardKeyText(candidate.name)}"`;
      if (candidate.cursor !== 'pointer') found['pointer-cursor'].push(key);

      const center = await reachableCenter(page, candidate.index);
      if (center === null) continue;
      await page.mouse.move(1, 1);
      await page.waitForTimeout(SETTLE_MILLISECONDS);
      const rest = await paintSignature(page, candidate.index);
      await page.mouse.move(center.x, center.y);
      await page.waitForTimeout(SETTLE_MILLISECONDS);
      const hovered = await paintSignature(page, candidate.index);
      await page.mouse.move(1, 1);
      if (rest !== '' && rest === hovered) found['pointer-hover'].push(key);

      // 키보드로 왔다는 신호(Shift)를 먼저 보내야 브라우저가 코드로 준 초점에도 :focus-visible을 건다.
      await page.keyboard.press('Shift');
      const focus = await page.evaluate(
        ({ selector, index }) => {
          const node = document.querySelectorAll<HTMLElement>(selector)[index];
          if (node === undefined) return { visible: false };
          node.focus();
          return { visible: node.matches(':focus-visible') };
        },
        { selector: PRESSABLE, index: candidate.index }
      );
      await page.waitForTimeout(SETTLE_MILLISECONDS);
      const focused = await paintSignature(page, candidate.index);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      if (focus.visible) focusChecked += 1;
      if (focus.visible && rest !== '' && rest === focused)
        found['pointer-focus-visible'].push(key);
      // 링크·트리거를 누르지는 않지만 초점이 판을 여는 부품(툴팁)이 있어 Esc로 닫고 다음 꼴로 간다.
      await page.keyboard.press('Escape');
    }

    // 키보드 신호를 줘도 :focus-visible이 한 번도 걸리지 않으면 초점 검사가 아무것도 재지 않은 것이다 — 통과로 넘기지 않는다.
    expect(
      focusChecked,
      `${screen.path}에서 키보드 초점(:focus-visible)을 하나도 재지 못했습니다`
    ).toBeGreaterThan(0);
    const rules = ['pointer-cursor', 'pointer-hover', 'pointer-focus-visible'] as const;
    for (const rule of rules) recordFound(rule, found[rule]);
    const failures = rules
      .map((rule) =>
        describeComparison(
          rule,
          compareWithBaseline(new Set(found[rule]), baseline[rule] ?? [], scope)
        )
      )
      .filter((text) => text !== '');
    expect(
      failures.length === 0,
      `커서·hover·초점 위반이 옛 위반 목록과 다릅니다:\n${failures.join('\n')}`
    ).toBe(true);
  });
}
