import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { scanForbidden, scanOutputDirectory } from './forbidden-scan.mjs';

const ruleIds = (files: Array<{ path: string; text: string }>) => scanForbidden(files).map((item) => item.rule);

describe('확장 금지 검사(ADR 0077)', () => {
  test('일부러 넣은 saveEftPrc 저장 주소를 잡는다', () => {
    expect(ruleIds([{ path: 'background.js', text: 'fetch("/ep/tm/300/saveEftPrc.do")' }])).toEqual(['eat-save-endpoint']);
  });

  test('입찰·재입찰·입찰취소 단추 이름을 잡는다', () => {
    expect(ruleIds([{ path: 'chunks/a.js', text: 'find("btn_eftPrc")' }])).toEqual(['eat-save-endpoint']);
    expect(ruleIds([{ path: 'chunks/b.js', text: 'find("btn_reEftPrc")' }])).toEqual(['eat-save-endpoint']);
    expect(ruleIds([{ path: 'chunks/c.js', text: 'find("btn_eftRtrcn")' }])).toEqual(['eat-cancel-button']);
  });

  test('DO_EFT_YN 값 Y는 어떤 꼴로 적어도 잡고 N은 통과시킨다', () => {
    for (const text of ['q="DO_EFT_YN=Y"', '{DO_EFT_YN:"Y"}', '{"DO_EFT_YN": "Y"}', 'set("DO_EFT_YN","Y")', 'DO_EFT_YN%3DY']) {
      expect(ruleIds([{ path: 'x.js', text }])).toEqual(['eat-bid-attempt-flag']);
    }
    for (const text of ['q="DO_EFT_YN=N"', '{DO_EFT_YN:"N"}', 'DO_EFT_YN=Yes']) {
      expect(ruleIds([{ path: 'x.js', text }])).toEqual([]);
    }
  });

  test('eaT 화면에 들어가는 스크립트의 누르기·제출 코드는 잡고 사이드 패널의 단추 코드는 통과시킨다', () => {
    const pressing = 'el.click();form.requestSubmit();el.dispatchEvent(new MouseEvent("click"))';
    expect(ruleIds([{ path: 'content-scripts/content.js', text: pressing }])).toEqual(['page-click', 'page-synthetic-pointer', 'page-form-submit']);
    expect(ruleIds([{ path: 'chunks/sidepanel.js', text: pressing }])).toEqual([]);
  });

  test('eaT 페이지 쪽 스크립트의 Nexacro transaction 호출을 잡는다', () => {
    expect(ruleIds([{ path: 'content-scripts/eat-state.js', text: 'form.transaction("svc","/ep/tm/300/x.do")' }])).toEqual(['page-nexacro-transaction']);
    expect(ruleIds([{ path: 'chunks/sidepanel.js', text: 'db.transaction("x")' }])).toEqual([]);
  });

  test('eaT 창을 닫거나 다시 불러오는 코드를 잡는다', () => {
    for (const closing of ['app.gv_cfMdi.form.gfn_closeMdiForm("win2310200")', 'frame.form.close()']) {
      expect(ruleIds([{ path: 'content-scripts/eat-state.js', text: closing }])).toEqual(['page-close-window']);
    }
    for (const reloading of ['work.reload()', 'location.reload()', 'frame.set_formurl("ep_tm::x.xfdl")', 'location.replace("/")', 'location.assign("/")']) {
      expect(ruleIds([{ path: 'content-scripts/eat-state.js', text: reloading }])).toEqual(['page-reload-window']);
    }
    expect(ruleIds([{ path: 'chunks/sidepanel.js', text: 'location.reload()' }])).toEqual([]);
  });

  test('산출물 폴더에 금지 문자열이 있으면 실패하고 비어 있으면 통과가 아니라 오류다', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'eatbid-forbidden-'));
    try {
      expect(() => scanOutputDirectory(root)).toThrow('스크립트가 없습니다');
      mkdirSync(path.join(root, 'chunks'));
      writeFileSync(path.join(root, 'chunks', 'ok.js'), 'console.log("ok")');
      expect(scanOutputDirectory(root).findings).toEqual([]);
      writeFileSync(path.join(root, 'chunks', 'bad.js'), 'x\nfetch("saveEftPrc.do")');
      expect(scanOutputDirectory(root).findings).toEqual([
        { path: 'chunks/bad.js', line: 2, rule: 'eat-save-endpoint', reason: expect.any(String) },
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    expect(() => scanOutputDirectory(path.join(root, 'missing'))).toThrow('폴더가 없습니다');
  });
});
