import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { verifyAdminPassword } from "../src/lib/admin-password";

test("environment password overrides only the configured existing account", async () => {
  const hash = await bcrypt.hash("fixture-old-password", 4);
  const config = { email: " Owner@Example.com ", password: "fixture-new-password" };
  assert.equal(await verifyAdminPassword("owner@example.com", config.password, hash, config), true);
  assert.equal(await verifyAdminPassword("owner@example.com", "fixture-old-password", hash, config), false);
  assert.equal(await verifyAdminPassword("owner@example.com", "wrong", hash, config), false);
  assert.equal(await verifyAdminPassword("other@example.com", "fixture-old-password", hash, config), true);
  assert.equal(await verifyAdminPassword("other@example.com", config.password, hash, config), false);
  assert.equal(await verifyAdminPassword("owner@example.com", config.password, null, config), false);
});

test("empty managed password fails closed and unmanaged accounts retain database authentication", async () => {
  const hash = await bcrypt.hash("fixture-old-password", 4);
  assert.equal(await verifyAdminPassword("owner@example.com", "fixture-old-password", hash, {}), true);
  assert.equal(await verifyAdminPassword("owner@example.com", "fixture-old-password", hash, { email: "owner@example.com", password: "" }), false);
  assert.equal(await verifyAdminPassword("owner@example.com", "", hash, { email: "owner@example.com", password: "" }), false);
  assert.equal(await verifyAdminPassword("owner@example.com", "fixture-old-password", hash, { password: "new" }), true);
});

test("password changes take effect on the next attempt and preserve exact password characters", async () => {
  const hash = await bcrypt.hash("fixture-old-password", 4);
  const config = { email: "owner@example.com", password: "  رمز-آزمایشی-123  " };
  assert.equal(await verifyAdminPassword(config.email, config.password, hash, config), true);
  assert.equal(await verifyAdminPassword(config.email, config.password.trim(), hash, config), false);
  const previous = config.password;
  config.password = "fixture-replacement-password";
  assert.equal(await verifyAdminPassword(config.email, previous, hash, config), false);
  assert.equal(await verifyAdminPassword(config.email, config.password, hash, config), true);
});
