/** @module 책임: 통화 대본을 보는 종이와 고치는 칸 가운데 하나를 보이고, 저장한 대본을 새로 읽기 전에도 바로 보이게 한다(#1693). */
'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { OperatorCallScriptRevision } from '@/api/operator-calls';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import { ScriptEditor } from '../_edit/components/script-editor';
import { newerRevision } from '../_edit/utils/script-draft';
import { ScriptSheets } from '../_sheet/components/script-sheets';
import { ScriptFrame } from './script-frame';

const TITLE_ID = 'call-script-title';

interface Editing {
  /** 고치기 시작한 대본이다. 처음 쓰는 대본이면 null이다. */
  readonly basis: OperatorCallScriptRevision | null;
}

export function ScriptScreen({
  fromServer
}: {
  /** 아직 쓴 대본이 없으면 null이다. */
  readonly fromServer: OperatorCallScriptRevision | null;
}) {
  /** 저장하거나 불러온 대본이다. 서버가 그린 대본보다 새것일 수 있다. */
  const [latest, setLatest] = useState<OperatorCallScriptRevision | null>(null);
  const [savedHere, setSavedHere] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const current = newerRevision(fromServer, latest);

  const edit = () => setEditing({ basis: current });
  // 고치는 칸이 사라지면 초점도 사라진다. 고치기를 시작한 단추로 돌려준다.
  const close = (revision: OperatorCallScriptRevision | null) => {
    flushSync(() => {
      if (revision !== null) setLatest(revision);
      setSavedHere(revision !== null);
      setEditing(null);
    });
    opener.current?.focus();
  };

  if (editing !== null) {
    return (
      <ScriptFrame titleId={TITLE_ID} editing>
        <ScriptEditor
          key={editing.basis?.changeId ?? 'first'}
          basis={editing.basis}
          onSaved={close}
          onCancel={() => close(null)}
          onLoadChanged={(basis) => {
            setLatest(basis);
            setEditing({ basis });
          }}
        />
      </ScriptFrame>
    );
  }
  if (current === null) {
    return (
      <ScriptFrame titleId={TITLE_ID}>
        <EmptyState
          title='저장한 통화 대본이 없어요'
          action={
            <Button ref={opener} onClick={edit}>
              대본 쓰기
            </Button>
          }
        />
      </ScriptFrame>
    );
  }
  return (
    <ScriptFrame
      titleId={TITLE_ID}
      actions={
        <>
          <Button ref={opener} variant='outline' className='h-11' onClick={edit}>
            고치기
          </Button>
          <Button className='h-11' onClick={() => window.print()}>
            인쇄
          </Button>
        </>
      }
    >
      {/* 저장하면 종이가 바뀐 대본으로 돌아온다. 보지 않는 사람에게는 말로 알린다. */}
      <p role='status' className='sr-only'>
        {savedHere ? '통화 대본을 저장했어요' : ''}
      </p>
      <ScriptSheets revision={current} />
    </ScriptFrame>
  );
}
