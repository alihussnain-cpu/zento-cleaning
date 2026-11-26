import test from 'node:test';
import assert from 'node:assert/strict';
import { readBookingMessage } from '../src/booking-messages.ts';

test('reads a booking request with a real date, time and address', () => {
  const booking=readBookingMessage('Service: Deep cleaning\nDate: 2030-07-04\nTime: 09:30\nAddress: 123 Main');
  assert.equal(booking.complete,true);
  assert.equal(booking.service,'Deep cleaning');
});
test('routes an incomplete or invalid date to office review', () => {
  assert.equal(readBookingMessage('Please call me').complete,false);
  assert.equal(readBookingMessage('Service: A\nDate: 2030-02-31\nTime: 12:00\nAddress: B').complete,false);
});
