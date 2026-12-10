import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BookingService } from '../src/booking.js';

test('move | transfers the booking and releases the old slot', () => {
  const service = new BookingService();
  const { id } = service.book('Anna', 1000);
  assert.equal(service.move(id, 2000).slot, 2000);
  assert.equal(service.book('Oleh', 1000).slot, 1000);
});

test('move | rejects a slot occupied by another booking', () => {
  const service = new BookingService();
  const { id } = service.book('Anna', 1000);
  service.book('Oleh', 2000);
  assert.throws(() => service.move(id, 2000), /Slot occupied/);
});

test('move | keeps the booking when its own slot is requested', () => {
  const service = new BookingService();
  const booking = service.book('Anna', 1000);
  assert.deepEqual(service.move(booking.id, 1000), booking);
});

