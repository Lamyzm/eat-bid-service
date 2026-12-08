/** @module 책임: 기계 토큰 해시를 `app.machine_credential`의 살아 있는 행과 그 principal의 기본 workspace로 해소하는 Drizzle adapter를 소유한다. */
import type { Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import type { MachineCredentialReader } from "../../../../platform/auth/machine-credential";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { identifier, rows, workspaceRole, type AccountDatabase } from "./account-sql";

interface MachinePrincipalRow {
  readonly principal_id: string | bigint;
  readonly workspace_id: string | bigint;
  readonly workspace_name: string;
  readonly role: string;
}

export class DrizzleMachineCredentialReader implements MachineCredentialReader {
  constructor(private readonly database: AccountDatabase) {}

  async findActive(tokenSha256: string, at: Temporal.Instant): Promise<ResolvedPrincipal | null> {
    // 사람 principal과 같은 기본 workspace·membership 경로로 해소한다. 기계라고 다른 범위 규칙을 두면 장부가 기계에게만 다른
    // 줄을 내게 된다.
    const result = await this.database.execute(sql`
      select principal.principal_id,
             workspace.workspace_id,
             workspace.name as workspace_name,
             membership.role
      from app.machine_credential credential
      join app.principal principal on principal.principal_id = credential.principal_id
      join app.principal_default_workspace defaults on defaults.principal_id = principal.principal_id
      join app.workspace workspace on workspace.workspace_id = defaults.workspace_id
      join app.workspace_membership membership
        on membership.workspace_id = workspace.workspace_id
       and membership.principal_id = principal.principal_id
      where credential.token_sha256 = ${tokenSha256}
        and credential.revoked_at is null
        and credential.expires_at > ${at.toString()}::timestamptz
    `);
    const row = rows<MachinePrincipalRow>(result)[0];
    return row
      ? {
        principalId: identifier(row.principal_id),
        workspace: { workspaceId: identifier(row.workspace_id), name: row.workspace_name, role: workspaceRole(row.role) },
      }
      : null;
  }
}
