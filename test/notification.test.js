import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BookingService } from '../src/booking.js';
import { FileNotifier } from '../src/notification.js';

const expected = { type: 'booking.created', id: 1, user: 'Anna', slot: 1000 };

test('unit | booking sends one event through the notifier double', () => {
  const events = [];
  const notifierDouble = { send: event => { events.push(event); } };
  new BookingService(notifierDouble).book('Anna', 1000);
  assert.deepEqual(events, [expected]);
});

test('integration | the file notifier persists the booking event as JSON', t => {
  const directory = mkdtempSync(join(tmpdir(), 'booking-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'notifications.jsonl');
  new BookingService(new FileNotifier(path)).book('Anna', 1000);
  assert.equal(readFileSync(path, 'utf8'), JSON.stringify(expected) + '\n');
});

test('integration full | persists successful bookings in order and skips rejected requests', t => {
  const directory = mkdtempSync(join(tmpdir(), 'booking-full-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const path = join(directory, 'notifications.jsonl');
  const service = new BookingService(new FileNotifier(path));
  service.book('Anna', 1000);
  assert.throws(() => service.book('Oleh', 1000), /Slot occupied/);
  const second = service.book('Oleh', 2000);
  const entries = readFileSync(path, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(entries, [expected, {
    type: 'booking.created', id: second.id, user: 'Oleh', slot: 2000
  }]);
});
