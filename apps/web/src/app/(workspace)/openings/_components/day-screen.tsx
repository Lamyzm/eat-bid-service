/** @module 책임: 고른 날·지역·범위를 제목 줄과 그림 자리에 이어 준다. 제목과 단추는 고르는 즉시 바뀌고, 그림은 그날의 본문이 온 뒤에 바뀐다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { AccountBusinessPicker } from '@/entities/business-picker/components/account-business-picker';
import { notifyFailure } from '@/shared/ui/notify';

import { AreaPicker } from '../_area/components/area-picker';
import { WhoPicker } from '../_area/components/who-picker';
import { DayCalendar } from '../_dates/components/day-calendar';
import { DayHeading } from '../_dates/components/day-heading';
import { useAccountBusinesses } from '../_hooks/use-account-businesses';
import { useDayBody } from '../_hooks/use-day-body';
import { useDayChoice } from '../_hooks/use-day-choice';
import { useDayView } from '../_hooks/use-day-view';
import { useIntakeMarks } from '../_hooks/use-intake-marks';
import type { OpeningLists } from '../_hooks/use-opening-lists';
import { useOpeningsScope } from '../_hooks/use-openings-scope';
import { useOpeningsSearch } from '../_hooks/use-openings-search';
import { usePane } from '../_hooks/use-pane';
import { ReplayHeading } from '../_replay/components/replay-heading';
import { useReplay } from '../_replay/hooks/use-replay';
import { countIn } from '../_utils/area-rules';
import { collectedAt, isDayUnread } from '../_utils/collected';
import { awardedIn, isSameRead, pendingIn } from '../_utils/day-body';
import { areaCounts } from '../_utils/day-choice';
import { dayMessage, type DayMessageAction } from '../_utils/day-message';
import { bodyTotals, dayTotals } from '../_utils/day-totals';
import { freshResults } from '../_utils/fresh-results';
import type { MessageButton } from './board-message';
import { CollectedAt } from './collected-at';
import { DayBoard } from './day-board';
import { FreshButton } from './fresh-button';
import { HeadingLayout } from './heading-layout';
import { OpeningsFrame } from './openings-frame';
import { Swap } from './swap';

export function DayScreen({ lists }: { readonly lists: OpeningLists }) {
  const { today } = useOpeningsScope();
  const { search, setSearch } = useOpeningsSearch();
  const { known, businesses } = useAccountBusinesses();
  const marks = useIntakeMarks();
  const pane = usePane();
  // 사업장이 없는 계정은 넣은 공고도 없다. 목록을 못 읽었을 때는 없다고 보지 않는다.
  const registered = !known || businesses.length > 0;
  const who = registered ? search.who : 'all';
  const choice = useDayChoice(lists, who);
  const { day, sido, homeSido } = choice;
  const { read, reread } = useDayBody(choice);
  const body = read.kind === 'ready' ? read.body : null;
  const shown = useDayView(body, { who, sort: search.sort, businessIds: search.biz });
  const replay = useReplay(shown?.view ?? null, {
    settled: read.kind === 'ready' && !read.waiting,
    day,
    sido,
    who,
    businessIds: search.biz
  });

  const { dates, myDays } = lists;
  const totals = dayTotals(day, dates.days, body);
  const mineCount =
    body !== null && shown !== null && isSameRead(body, choice)
      ? shown.mineCount
      : countIn(
          myDays.find((entry) => entry.day === day),
          sido
        );
  const fresh = freshResults(dates.days, {
    day,
    today,
    landing: choice.landing,
    drawn: body?.day === today ? awardedIn(body) : null
  });
  const openDay = (next: string) => void setSearch({ day: next });
  const takeFresh = async () => {
    if (await reread()) return;
    // 그림은 그대로 남으므로 받지 못했다는 것을 따로 알린다.
    const { title } = customerStateCopy('cell.read-failed', { subject: '새 결과' });
    notifyFailure(title, { id: 'openings-fresh' });
  };

  return (
    <OpeningsFrame
      heading={
        <Swap
          replaying={replay.target !== null}
          replay={<ReplayHeading day={day} replay={replay} />}
        >
          <HeadingLayout
            dates={
              <DayHeading
                choice={choice}
                onDay={openDay}
                calendar={
                  <DayCalendar
                    day={day}
                    days={dates.days.map((entry) => ({
                      day: entry.day,
                      count: countIn(entry, sido)
                    }))}
                    from={dates.from}
                    today={today}
                    onDay={openDay}
                  />
                }
              />
            }
            fresh={
              fresh === null ? null : (
                <FreshButton
                  fresh={fresh}
                  onClick={fresh.kind === 'redraw' ? () => void takeFresh() : () => openDay(today)}
                />
              )
            }
            collected={<CollectedAt at={collectedAt(marks, { day, today })} />}
            area={
              <AreaPicker
                sido={sido}
                homeSido={homeSido}
                total={totals.total}
                areas={areaCounts(dates.sidos, totals.bySido)}
                onArea={(area) => void setSearch({ area })}
              />
            }
            who={
              <WhoPicker
                who={who}
                mineCount={mineCount}
                registered={registered}
                onWho={(next) => void setSearch({ who: next })}
              />
            }
            picker={
              <AccountBusinessPicker
                businesses={businesses}
                picked={search.biz}
                onPick={(biz) => void setSearch({ biz: [...biz] })}
              />
            }
          />
        </Swap>
      }
    >
      <DayBoard read={read} shown={shown} homeSido={homeSido} empty={message()} replay={replay} />
    </OpeningsFrame>
  );

  function message() {
    if (body === null || shown === null) return null;
    const drawn = bodyTotals(body);
    const said = dayMessage(shown.view, {
      pane,
      areaName: dates.sidos.find(({ id }) => id === body.sido)?.name ?? null,
      dayTotal: drawn.total,
      areaTotal: countIn(drawn, body.sido),
      // 지난 날에 끝내 명단이 나오지 않은 공고까지 기다리라고 하지 않는다.
      areaPending: body.day === today && pendingIn(body) > 0,
      unread: isDayUnread(marks, body.day)
    });
    return said === null ? null : { ...said, button: buttonOf(said.action) };
  }

  function buttonOf(action: DayMessageAction): MessageButton | null {
    switch (action) {
      case 'previous-day': {
        const { previousDay } = choice;
        return previousDay === null
          ? null
          : { label: '이전 개찰일 보기', onClick: () => openDay(previousDay) };
      }
      case 'whole-country':
        return { label: '전국 보기', onClick: () => void setSearch({ area: 'all' }) };
      case 'all-notices':
        return { label: '모든 공고 보기', onClick: () => void setSearch({ who: 'all' }) };
      case 'table':
        return { label: '표로 보기', onClick: () => void setSearch({ view: 'table' }) };
    }
  }
}
