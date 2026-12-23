/**
 * @module 책임: 홈 전국 칸의 첫 읽기(개찰 수·오늘 올라온 공고·수집 표지)를 주입받아 한꺼번에 실행한다. 계정과 무관한 공개 사실이라 사업장이 없거나 이용권이
 * 끝난 계정에서도 같은 답이고, 하나가 실패해도 나머지 칸은 그대로 선다.
 */
import type {
  IntakeOpeningsV1Response,
  IntakeStatusV1Response,
  RecentNoticesRead
} from '@/api/intake';

/** 읽은 답이다. 못 읽은 것은 null이고, 그 칸은 브라우저가 다시 부른다. */
export interface NationalFirstReads {
  readonly openings: IntakeOpeningsV1Response | null;
  readonly notices: RecentNoticesRead | null;
  readonly marks: IntakeStatusV1Response | null;
}

export interface NationalDependencies {
  readonly readOpenings: () => Promise<IntakeOpeningsV1Response>;
  readonly readNotices: () => Promise<RecentNoticesRead>;
  readonly readMarks: () => Promise<IntakeStatusV1Response>;
}

export async function loadNational({
  readOpenings,
  readNotices,
  readMarks
}: NationalDependencies): Promise<NationalFirstReads> {
  const [openings, notices, marks] = await Promise.all([
    readOpenings().catch(() => null),
    readNotices().catch(() => null),
    readMarks().catch(() => null)
  ]);
  return { openings, notices, marks };
}
