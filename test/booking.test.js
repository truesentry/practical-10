import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BookingService } from '../src/booking.js';
import { priceInKopecks } from '../src/price.js';

const minute = 60_000;
const slot = 180 * minute;

test('slot | creates a booking for a free slot', () => {
  assert.equal(new BookingService().book('Anna', slot).slot, slot);
});

test('slot | rejects a slot just booked by another user', () => {
  const service = new BookingService();
  service.book('Anna', slot);
  assert.throws(() => service.book('Oleh', slot), /Slot occupied/);
});

test('slot | accepts a slot released before the request is processed', async () => {
  const service = new BookingService();
  const original = service.book('Anna', slot);
  const request = Promise.resolve().then(() => service.book('Oleh', slot));
  service.cancel(original.id, 0);
  assert.equal((await request).user, 'Oleh');
});

for (const minutes of [121, 120]) {
  test(`cancel | allows cancellation with ${minutes} minutes left`, () => {
    const service = new BookingService();
    const booking = service.book('Anna', slot);
    service.cancel(booking.id, slot - minutes * minute);
    assert.equal(service.book('Oleh', slot).slot, slot);
  });
}

test('cancel | rejects cancellation with 119 minutes left', () => {
  const service = new BookingService();
  const booking = service.book('Anna', slot);
  assert.throws(() => service.cancel(booking.id, slot - 119 * minute), /Too late/);
  assert.throws(() => service.book('Oleh', slot), /Slot occupied/);
});

test('limit | allows the third active booking', () => {
  const service = new BookingService();
  service.book('Anna', slot);
  service.book('Anna', slot + minute);
  assert.equal(service.book('Anna', slot + 2 * minute).id, 3);
});

test('limit | rejects the fourth active booking for the same user', () => {
  const service = new BookingService();
  for (let index = 0; index < 3; index++) service.book('Anna', slot + index * minute);
  assert.throws(() => service.book('Anna', slot + 3 * minute), /Booking limit/);
  assert.equal(service.book('Oleh', slot + 3 * minute).user, 'Oleh');
});

test('limit | allows a new booking after one of three is cancelled', () => {
  const service = new BookingService();
  const first = service.book('Anna', slot);
  service.book('Anna', slot + minute);
  service.book('Anna', slot + 2 * minute);
  service.cancel(first.id, 0);
  assert.equal(service.book('Anna', slot + 3 * minute).id, 4);
});

test('price | computes the cost of two hours', () => {
  assert.equal(priceInKopecks(120, 12_000), 24_000);
});

test('price | rounds fractional duration to the nearest kopeck', () => {
  assert.equal(priceInKopecks(0.3, 100), 1);
  assert.equal(priceInKopecks(0.2, 100), 0);
});

test('price | zero duration costs zero', () => {
  assert.equal(priceInKopecks(0, 12_000), 0);
});

test('price | rejects a negative hourly rate', () => {
  assert.throws(() => priceInKopecks(60, -1), /Invalid rate/);
});

test('payment | charges a booking on its first payment', async () => {
  const service = new BookingService();
  const { id } = service.book('Anna', slot);
  assert.equal(await service.pay(id, bookingId => `receipt-${bookingId}`), 'receipt-1');
});

test('payment | concurrent requests share one charge', async () => {
  const service = new BookingService();
  const { id } = service.book('Anna', slot);
  let charges = 0;
  const charge = () => `receipt-${++charges}`;
  assert.deepEqual(await Promise.all([service.pay(id, charge), service.pay(id, charge)]),
    ['receipt-1', 'receipt-1']);
  assert.equal(charges, 1);
});

test('payment | an already paid booking returns the original receipt', async () => {
  const service = new BookingService();
  const { id } = service.book('Anna', slot);
  await service.pay(id, () => 'receipt-1');
  assert.equal(await service.pay(id, () => assert.fail('Duplicate charge')), 'receipt-1');
});

test('payment | a rejected charge can be retried', async () => {
  const service = new BookingService();
  const { id } = service.book('Anna', slot);
  await assert.rejects(service.pay(id, () => { throw new Error('Declined'); }), /Declined/);
  assert.equal(await service.pay(id, () => 'receipt-1'), 'receipt-1');
});
