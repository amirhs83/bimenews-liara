import assert from "node:assert/strict";
import { test } from "node:test";
import symbols from "../src/data/symbols.json";
import { getPrices } from "../src/lib/stock-prices";

test("price requests share a refresh and preserve the last snapshot on failure", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-16T05:30:00Z") });

  const rows = symbols.map(({ symbol, fullName }) => ({
    symbol,
    full_name: fullName,
    close: 100,
    yesterday: 95,
  }));
  const makeResponse = () => Response.json({
    updated_at: "2026-12-16T05:30:00Z",
    items: rows,
  });
  let resolveResponse!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  const fetchPrices = t.mock.method(globalThis, "fetch", () => response);

  const simultaneous = Promise.all(Array.from({ length: 20 }, () => getPrices()));
  assert.equal(fetchPrices.mock.callCount(), 1);
  resolveResponse(makeResponse());
  const results = await simultaneous;
  assert.equal(results[0].prices.length, symbols.length);
  assert.equal(results[0].stale, false);
  assert.equal(results[0].marketOpen, true);
  assert.ok(results.every((result) => result.fetchedAt === results[0].fetchedAt));

  await getPrices();
  assert.equal(fetchPrices.mock.callCount(), 1);

  t.mock.timers.tick(15_001);
  fetchPrices.mock.mockImplementationOnce(() => Promise.reject(new Error("upstream unavailable")));
  const stale = await Promise.all([getPrices(), getPrices()]);
  assert.equal(fetchPrices.mock.callCount(), 2);
  assert.ok(stale.every((result) => result.stale));
  assert.deepEqual(stale[1].prices, results[0].prices);

  fetchPrices.mock.mockImplementation(async () => makeResponse());
  const recovered = await getPrices();
  assert.equal(fetchPrices.mock.callCount(), 3);
  assert.equal(recovered.stale, false);
});
