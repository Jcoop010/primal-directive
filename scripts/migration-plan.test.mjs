import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isMigrationFile, migrationName, pendingMigrations } from "./migration-plan.mjs";
import { projectRoot } from "./with-app-env.mjs";

const AUTH_MIGRATION = "0001_auth.sql";

function authSchemaCopy(root) {
  const copy = join(root, "migrations", AUTH_MIGRATION);
  const source = join(root, "migrations/auth", AUTH_MIGRATION);
  if (!existsSync(copy) || !existsSync(source)) return null;
  return { copy: readFileSync(copy, "utf8"), source: readFileSync(source, "utf8") };
}

test("_migrations keys on basename, not path", () => {
  assert.equal(migrationName("/migrations/0002_todos.sql"), "0002_todos.sql");
  assert.equal(migrationName("migrations/auth/0001_auth.sql"), "0001_auth.sql");
  assert.equal(migrationName("0001_auth.sql"), "0001_auth.sql");
});

test("a file already applied from another directory does not re-apply", () => {
  assert.deepEqual(pendingMigrations(["/migrations/0001_auth.sql"], ["0001_auth.sql"]), []);
});

test("pending migrations are returned in name order", () => {
  assert.deepEqual(
    pendingMigrations(
      ["/migrations/0003_c.sql", "/migrations/0001_a.sql", "/migrations/0002_b.sql"],
      ["0001_a.sql"],
    ),
    [
      { name: "0002_b.sql", path: "/migrations/0002_b.sql" },
      { name: "0003_c.sql", path: "/migrations/0003_c.sql" },
    ],
  );
});

test("non-.sql entries are dropped (readdir also yields the auth/ directory)", () => {
  assert.equal(isMigrationFile("auth"), false);
  assert.deepEqual(pendingMigrations(["auth", "README.md"], []), []);
});

test("the enabled app exposes auth, app-state, security, and automation migrations to the migration runner", () => {
  const migrationsDir = join(projectRoot(), "migrations");
  assert.deepEqual(pendingMigrations(readdirSync(migrationsDir), []), [
    { name: "0001_auth.sql", path: "0001_auth.sql" },
    { name: "0002_app_state.sql", path: "0002_app_state.sql" },
    { name: "0003_security_hardening.sql", path: "0003_security_hardening.sql" },
    { name: "0004_automation_runs.sql", path: "0004_automation_runs.sql" },
    { name: "0005_outreach_delivery.sql", path: "0005_outreach_delivery.sql" },
    { name: "0006_billing.sql", path: "0006_billing.sql" },
    { name: "0007_mailboxes.sql", path: "0007_mailboxes.sql" },
    { name: "0008_mailbox_connection_tests.sql", path: "0008_mailbox_connection_tests.sql" },
    { name: "0009_agent_signals.sql", path: "0009_agent_signals.sql" },
    { name: "0010_agent_signals_approved_status.sql", path: "0010_agent_signals_approved_status.sql" },
    { name: "0011_agent_signals_scoring.sql", path: "0011_agent_signals_scoring.sql" },
    { name: "0012_agent_signals_conversion.sql", path: "0012_agent_signals_conversion.sql" },
    { name: "0013_band_booking_routing.sql", path: "0013_band_booking_routing.sql" },
    { name: "0014_routing_gap_and_yield.sql", path: "0014_routing_gap_and_yield.sql" },
    { name: "0015_post_show_settlement_and_runs.sql", path: "0015_post_show_settlement_and_runs.sql" },
    { name: "0016_show_advance_day_sheet.sql", path: "0016_show_advance_day_sheet.sql" },
    { name: "0017_security_rls_and_signal_tenancy.sql", path: "0017_security_rls_and_signal_tenancy.sql" },
    { name: "0018_settlement_auditor_corridor_billing.sql", path: "0018_settlement_auditor_corridor_billing.sql" },
    { name: "0019_off_season_vault_plan.sql", path: "0019_off_season_vault_plan.sql" },
    { name: "0020_beta_vip_invite.sql", path: "0020_beta_vip_invite.sql" },
    { name: "0021_vip_granted_at.sql", path: "0021_vip_granted_at.sql" },
  ]);
  assert.ok(readdirSync(join(migrationsDir, "auth")).includes("0001_auth.sql"));
});

test("this workspace's auth schema copy is byte-identical to its source", () => {
  const pair = authSchemaCopy(projectRoot());
  assert.ok(pair);
  assert.equal(
    pair.copy,
    pair.source,
    "migrations/0001_auth.sql must stay a verbatim copy of migrations/auth/0001_auth.sql",
  );
});

test("the copy check reads both files and catches an edit", () => {
  const root = mkdtempSync(join(tmpdir(), "auth-schema-"));
  mkdirSync(join(root, "migrations/auth"), { recursive: true });
  writeFileSync(join(root, "migrations/auth", AUTH_MIGRATION), "create table t ();\n");
  assert.equal(authSchemaCopy(root), null);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t ();\n");
  const same = authSchemaCopy(root);
  assert.equal(same.copy, same.source);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t (x int);\n");
  const drifted = authSchemaCopy(root);
  assert.notEqual(drifted.copy, drifted.source);
});
