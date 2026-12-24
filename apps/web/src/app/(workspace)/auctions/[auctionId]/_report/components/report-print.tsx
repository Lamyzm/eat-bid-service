/** @module 책임: 보고서를 문서 끝에 잠시 세우고 브라우저의 인쇄 창을 연다. 인쇄 창이 닫히면 걷는다. PDF로 저장하는 일은 브라우저가 한다. */
'use client';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';
import { useEffect, useEffectEvent } from 'react';
import { createPortal } from 'react-dom';

import { useReport } from '../hooks/use-report';
import { ReportSheet } from './report-sheet';

export default function ReportPrint({
  outcome,
  onDone
}: {
  readonly outcome: MyAuctionOutcomeV1Response;
  readonly onDone: () => void;
}) {
  const report = useReport(outcome);
  const ready = report !== null;
  const done = useEffectEvent(onDone);
  useEffect(() => {
    if (!ready) return;
    // 어두운 화면의 색으로 찍으면 종이에서 글이 흐리다. 인쇄하는 동안만 밝은 색을 쓴다.
    const root = document.documentElement;
    const dark = root.classList.contains('dark');
    const scheme = root.style.colorScheme;
    const finish = () => done();
    window.addEventListener('afterprint', finish, { once: true });
    const frame = requestAnimationFrame(() => {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
      window.print();
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', finish);
      root.classList.toggle('dark', dark);
      root.style.colorScheme = scheme;
    };
  }, [ready]);
  return report === null ? null : createPortal(<ReportSheet report={report} />, document.body);
}
