'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fit, validVector, isDuplicate } = require('./matcher');
const point = (x, y = 0) => [x, y, ...Array(126).fill(0)];
const person = (id, center) => ({ id, examples: [-.07, 0, .07].map(y => point(center, y)) });

test('validates 128 finite dimensions and rejects duplicates', () => {
  assert.equal(validVector(point(.1)), true);
  assert.equal(validVector([1, 2]), false);
  assert.equal(validVector(point(Infinity)), false);
  assert.equal(isDuplicate(point(.01), [point(0)]), true);
  assert.equal(isDuplicate(point(.07), [point(0)]), false);
});

test('matches multiple enrolled people and leaves far faces unknown', () => {
  const guess = fit([person('a', 0), person('b', .85)]);
  assert.equal(guess(point(.18)).id, 'a');
  assert.equal(guess(point(.7)).id, 'b');
  assert.equal(guess(point(1.8)), null);
});

test('rejects ambiguous matches and does not require two people', () => {
  assert.equal(fit([person('a', 0), person('b', .8)])(point(.4)), null);
  assert.equal(fit([person('a', 0)])(point(.24)).id, 'a');
  assert.equal(fit([person('a', 0)])(point(.65)), null);
  assert.equal(fit([])(point(0)), null);
});
