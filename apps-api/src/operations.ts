export function cents(value: unknown): number {
  const raw = String(value ?? '');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw))
    throw new Error(
      'Enter a nonnegative amount with at most two decimal places',
    );
  const [whole, fraction = ''] = raw.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function payrollNet(
  salary: unknown,
  overtime: unknown,
  deductions: unknown,
): number {
  const net = cents(salary) + cents(overtime || 0) - cents(deductions || 0);
  if (net < 0) throw new Error('Deductions exceed gross pay');
  return net / 100;
}

export function overlaps(
  a: { time: string; duration: number },
  b: { time: string; duration: number },
) {
  const start = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return (
    start(a.time) < start(b.time) + b.duration &&
    start(b.time) < start(a.time) + a.duration
  );
}
