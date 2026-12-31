import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

function statements(sql) {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

function load(name) {
  return readFileSync(new URL(`../migrations/${name}`, import.meta.url), "utf8");
}

test("the migration scripts create the tables and can run twice", () => {
  const db = new DatabaseSync(":memory:");
  const apply = () => {
    db.exec(statements(load("0001_init.sql")).join(";\n"));
    db.exec(statements(load("0002_seed.sql")).join(";\n"));
  };
  apply();
  apply();
  const users = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  const product = db.prepare("SELECT price_zar_cents FROM products WHERE slug = 'soul-nine-journey'").get();
  assert.equal(users.name, "users");
  assert.equal(product.price_zar_cents, 19900);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM products").get().n, 1);
});
