/**
 * @module 책임: workspace의 사람(workspace·principal 쌍)마다 내 결과를 어디까지 확인했는지 남기는 '확인함' 커서
 * (`app.result_seen_cursor`)를 사용자 작성 상태로 소유한다(ADR 0129 결정 2).
 *
 * 홈은 이 커서보다 늦게 발행된 내 결과가 있으면 '결과가 새로 나옴'으로 판정한다. 확인은 사람의 행위이고 결과는 workspace의 것이라
 * 키가 둘의 쌍이다. 사람 단위로만 두면 한 workspace 홈을 본 것이 다른 workspace의 결과까지 확인한 것이 되고, workspace 단위로만
 * 두면 같은 workspace의 다른 구성원이 본 결과가 내게서 사라진다. 결과(회차)마다 줄을 두지 않는 까닭은 판정에 쓰는 것이 마지막 확인
 * 시각 하나뿐이기 때문이다. 브라우저 저장소에 두면 다른 PC에서 같은 결과가 다시 새로 보인다(AGENTS 1).
 */
import { bigint, foreignKey, primaryKey, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { workspaceMembership } from "./workspaces.js";

export const resultSeenCursor = appSchema.table(
  "result_seen_cursor",
  {
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    /**
     * 화면에 보인 새 결과 가운데 가장 늦게 발행된 결과의 발행 시각이다. 우리 수집이 결과를 발행한 시각이며 eaT가 명단을 올린 시각도,
     * 브라우저 시각도 아니다. 커서는 뒤로 가지 않고 서버 Clock의 지금보다 앞서지 않는다 — 둘 다 쓰는 command가 지킨다.
     */
    seenThrough: timestamp("seen_through", { withTimezone: true }).notNull(),
    // 커서가 마지막으로 움직인 때다. 기본값을 두지 않고 command가 주입된 Clock의 시각을 넣는다(AGENTS 15).
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "result_seen_cursor_pkey", columns: [table.workspaceId, table.principalId] }),
    /**
     * principal과 workspace를 따로 가리키지 않고 membership 쌍을 가리킨다. 따로 걸면 속하지 않은 workspace의 커서가 저장될 수 있다.
     * 구성원이 workspace에서 빠지면 그 사람의 확인 기록은 뜻이 없으므로 함께 지운다. 묶어 두지 않으면 커서 하나가 구성원 빼기를 막는다.
     * 열 이름이 길어 자동 이름이 해시로 나오므로 이름을 고정한다.
     */
    foreignKey({
      name: "result_seen_cursor_membership_fkey",
      columns: [table.workspaceId, table.principalId],
      foreignColumns: [workspaceMembership.workspaceId, workspaceMembership.principalId],
    }).onDelete("cascade"),
  ],
);
