import { test } from "node:test";
import assert from "node:assert/strict";
import { NUM_POINTS, numPoints } from "../constants";

test("numPoints pays by distance from the real number", () => {
  assert.equal(numPoints(5, 5), NUM_POINTS.exactMatch);
  assert.equal(numPoints(5, 6), NUM_POINTS.close);
  assert.equal(numPoints(5, 3), NUM_POINTS.near);
  assert.equal(numPoints(5, 9), 0);
  assert.equal(numPoints(5, null), 0); // timed out, nothing picked
});
