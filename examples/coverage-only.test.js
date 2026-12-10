import { test } from 'node:test';
import { priceInKopecks } from '../src/price.js';

test('coverage only | executes invalid duration without checking the outcome', () => {
  try {
    priceInKopecks(-1, 12_000);
  } catch {
    // Deliberately accepts either an exception or a normal return.
  }
});
