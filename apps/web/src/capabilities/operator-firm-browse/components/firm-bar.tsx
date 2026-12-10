/**
 * @module 책임: 운영자의 업체 막대(업체 검색·최근 본 업체 칩·내 업체로)를 그리고, 고른 업체를 최근 본 업체에 남긴 뒤 주소(`firm`)에
 * 실어 서버 조회를 다시 부른다(#251). 넣을 공고와 성적(#403)이 같은 막대를 쓴다.
 *
 * 막대를 그릴지는 page가 세션의 운영자 표시로 정한다. 권한의 권위는 서버 guard다 — 막대 없이 주소에 `firm`을 적어도 서버가 다시
 * 판정한다.
 */
'use client';
import { useQueryStates } from 'nuqs';
import { useId, useRef, useState, useTransition } from 'react';

import { recordOperatorRecentFirm } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList
} from '@/shared/ui/combobox';
import { controlPillClass } from '@/shared/ui/control-pill';
import { Icons } from '@/shared/ui/icons';
import { notifyFailure } from '@/shared/ui/notify';
import { Spinner } from '@/shared/ui/spinner';

import { firmSearchMaxLength, useFirmSearch, type FirmSearchState } from '../hooks/use-firm-search';
import { firmSearchParsers, isWholeBusinessNumber } from '../utils/firm-search';
import type { FirmChip, FirmOption } from '../utils/firm-text';

const EMPTY_TEXT: Record<Exclude<FirmSearchState['kind'], 'found'>, string> = {
  idle: '두 글자 이상 적어 주세요',
  searching: '찾는 중이에요',
  failed: '찾지 못했어요. 잠시 뒤 다시 적어 주세요.'
};

function FirmOptionText({ option }: { readonly option: FirmOption }) {
  return (
    <span className='grid min-w-0 gap-0.5'>
      <span className='truncate text-body font-bold'>
        {option.name}
        {option.businessNumber === null ? null : (
          <span className='ml-2 text-label font-semibold text-muted-foreground tabular-nums'>
            {option.businessNumber}
          </span>
        )}
      </span>
      {option.latest === null ? null : (
        <span className='truncate text-label text-muted-foreground'>{option.latest}</span>
      )}
    </span>
  );
}

/**
 * 제목 줄 오른쪽에 선다. 따로 한 줄을 차지하면 첫 화면에 드는 공고 줄이 폭마다 한 줄씩 밀린다(#241 정본, 2026-12-05 e2e 측정).
 */
export function FirmBar({ recent }: { readonly recent: readonly FirmChip[] }) {
  const id = useId();
  const pill = useRef<HTMLSpanElement>(null);
  const [pending, startTransition] = useTransition();
  const [{ firm }, setSearch] = useQueryStates(firmSearchParsers, {
    shallow: false,
    history: 'push',
    scroll: false,
    startTransition
  });
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const search = useFirmSearch(text);
  const options = search.kind === 'found' ? search.options : [];

  // 남긴 뒤에 주소를 바꾼다. 주소가 바뀌면 서버가 칩 줄을 다시 읽으므로, 먼저 남겨야 고른 업체가 칩 맨 앞에 선다. 남기지 못해도
  // 둘러보기는 연다 — 칩은 다시 찾는 편의일 뿐이다.
  //
  // 남기는 동안 다른 업체를 누르면 받지 않는다. 두 요청이 따로 돌면 끝나는 순서가 누른 순서와 달라 주소가 마지막에 누른 업체가
  // 아닌 쪽으로 간다.
  const choose = async (firmId: string) => {
    if (recording) return;
    setText('');
    setRecording(true);
    try {
      await recordOperatorRecentFirm(firmId);
    } catch {
      notifyFailure('최근 본 업체에 남기지 못했어요.', { id: 'operator-recent-firm' });
    } finally {
      setRecording(false);
    }
    void setSearch({ firm: firmId });
  };
  const busy = pending || recording;

  return (
    <div
      role='group'
      aria-label='업체 둘러보기'
      aria-busy={busy}
      /*
        휴대폰 폭에서는 검색 칸 하나가 앱 폭을 넘어 문서를 가로로 민다. 좁으면 제목 아래 제 줄로 내려 폭을 다 쓴다.
        1024부터는 한 줄에 못 들어간 칩을 접지 않고 다음 줄로 넘긴다 — 한 줄로 묶었더니 둘째 칩이 말없이 잘렸다(2026-12-06 판정).
        그 사이 폭(683)에서는 넘기지 않는다. 막대가 두 줄이 되면 첫 화면에 드는 공고 줄이 한 줄 깎여 e2e 문턱 아래로 떨어진다.
      */
      className='flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:flex-1 sm:flex-nowrap sm:justify-end lg:flex-wrap'
    >
      {/* 자리를 늘 비워 둔다. 진행 표시가 나타날 때 칸이 옆으로 밀리면 고르려던 줄이 손 밑에서 움직인다. */}
      <span className='flex size-4 shrink-0 items-center justify-center'>
        {busy ? <Spinner className='text-muted-foreground' /> : null}
      </span>
      <Combobox
        items={options.map((option) => option.firmId)}
        // 후보는 서버가 이미 골랐다. 화면이 다시 거르면 사업자번호로 찾은 후보가 이름에 그 숫자가 없어 사라진다.
        filter={null}
        value={null}
        inputValue={text}
        onInputValueChange={(next, details) => {
          // 항목을 누르면 Base UI가 칸을 그 항목 글로 채우려 한다. 칸은 사람이 적은 글만 따른다.
          if (details.reason === 'input-change' || details.reason === 'input-clear') setText(next);
        }}
        onValueChange={(next: string | null) => {
          if (next !== null) void choose(next);
        }}
      >
        <span
          ref={pill}
          className={cn(
            controlPillClass,
            'h-10 w-full min-w-0 gap-2 px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 sm:w-64 sm:shrink-0'
          )}
        >
          <Icons.search aria-hidden className='size-4 shrink-0 text-muted-foreground' />
          <label
            htmlFor={`${id}-firm`}
            className='text-label whitespace-nowrap text-muted-foreground'
          >
            업체 검색
          </label>
          <ComboboxInput
            id={`${id}-firm`}
            placeholder='사업자번호나 이름'
            maxLength={firmSearchMaxLength}
            autoComplete='off'
            className='h-full min-w-0 border-0 bg-transparent px-0 text-body focus-visible:ring-0'
          />
        </span>
        {/* 팝업은 글자 자리가 아니라 알약에 맞춰 선다. 안 그러면 왼쪽 선이 라벨 너비만큼 어긋난다. */}
        <ComboboxContent anchor={pill} className='w-96'>
          {/* 후보가 있으면 빈 자리 글을 아예 그리지 않는다. 숨은 채로 두면 팝업 머리에 빈 띠가 남는다. */}
          {options.length === 0 ? (
            <ComboboxEmpty>
              {search.kind !== 'found'
                ? EMPTY_TEXT[search.kind]
                : isWholeBusinessNumber(text)
                  ? '이 사업자번호로 투찰한 업체가 없어요'
                  : '그런 업체가 없어요'}
            </ComboboxEmpty>
          ) : null}
          <ComboboxList className='max-h-80 overflow-y-auto'>
            {(firmId: string) => {
              const option = options.find((entry) => entry.firmId === firmId);
              return option === undefined ? null : (
                <ComboboxItem key={firmId} value={firmId} className='py-2'>
                  <FirmOptionText option={option} />
                </ComboboxItem>
              );
            }}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {recent.length === 0 ? null : (
        <div
          role='group'
          aria-label='최근 본 업체'
          /*
            1024부터는 줄어들지 않고 제 폭을 갖는다. 줄어들게 두면 부모가 줄을 바꿀 기회 없이 칩이 칸 안에서 잘린다. 칩이 한 줄
            폭을 넘길 만큼 많으면 그때만 가로로 민다.
          */
          className='flex min-w-0 flex-1 items-center gap-2 overflow-x-auto lg:max-w-full lg:flex-none'
        >
          <span aria-hidden className='shrink-0 text-label font-bold text-muted-foreground'>
            최근
          </span>
          {recent.map((chip) => (
            <button
              key={chip.firmId}
              type='button'
              // 칩은 지금 둘러보는 업체 하나를 가리키는 자리라 토글(aria-pressed)이 아니라 지금 고른 것(aria-current)이다.
              aria-current={chip.firmId === firm ? 'true' : undefined}
              onClick={() => void choose(chip.firmId)}
              className={cn(
                'pressable h-10 shrink-0 rounded-control px-3.5 text-body font-bold whitespace-nowrap',
                chip.firmId === firm ? 'bg-foreground text-card' : 'bg-card hover:bg-muted'
              )}
            >
              {chip.name}
            </button>
          ))}
        </div>
      )}
      {firm === null ? null : (
        <Button
          variant='outline'
          size='sm'
          /* 둘러보기에서 빠져나오는 유일한 길이라 칩과 같은 높이로 선다. */
          className='h-10 shrink-0'
          onClick={() => void setSearch({ firm: null })}
        >
          내 업체로
        </Button>
      )}
    </div>
  );
}
