import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, payrollNet, overlaps } from '../src/operations.ts';

test('money is parsed in integer cents', () => {
  assert.equal(cents('0.10') + cents('0.20'), 30);
  assert.throws(() => cents('1.001'));
  assert.throws(() => cents('-5'));
});

test('payroll adds overtime pay and subtracts deductions', () => {
  assert.equal(payrollNet('100.01','10.20','5.10'),105.11);
  assert.throws(() => payrollNet(100,0,101));
});

test('overlapping shifts conflict but adjacent bookings are permitted', () => {
  const booking = {time:'09:00',duration:60};
  assert.equal(overlaps(booking,{time:'09:59',duration:30}),true);
  assert.equal(overlaps(booking,{time:'10:00',duration:30}),false);
});
