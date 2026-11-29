const assert = require('node:assert/strict');
const { test } = require('node:test');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

function billedOrder(items, coupon = '') {
  const { subtotal, discount, tax, total } = pricing.computeTotals(items, coupon);
  return { id: 1001, date: '15/06/2021', items, coupon, subtotal, discount, tax, total };
}

test('checkout caps the coupon and applies HSN GST to discounted lines', () => {
  const items = [
    { name: 'Rice', hsn: '1006', price: 600, qty: 2 },
    { name: 'Ghee', hsn: '0405', price: 800, qty: 1 }
  ];
  const { lines, ...totals } = pricing.computeTotals(items, 'SAVE10');

  assert.deepEqual(totals, {
    subtotal: 2000, discount: 150, taxable: 1850, tax: 144.30,
    cgst: 72.15, sgst: 72.15, total: 1994.30
  });
  assert.deepEqual(lines.map(({ discount, taxable, gstPercent, tax }) =>
    ({ discount, taxable, gstPercent, tax })), [
    { discount: 90, taxable: 1110, gstPercent: 5, tax: 55.50 },
    { discount: 60, taxable: 740, gstPercent: 12, tax: 88.80 }
  ]);
});

test('CURRENT BEHAVIOUR: invoice uses gross 18% GST on HSN lines and an uncapped tax-inclusive coupon', () => {
  const order = billedOrder([
    { name: 'Rice', hsn: '1006', price: 600, qty: 2 },
    { name: 'Ghee', hsn: '0405', price: 800, qty: 1 }
  ], 'SAVE10');
  const { rows, ...totals } = invoice.computeInvoiceFigures(order);

  assert.equal(order.total, 1994.30);
  assert.deepEqual(totals, {
    subtotal: 2000, discount: 236, tax: 360, cgst: 180, sgst: 180, total: 2124
  });
  assert.deepEqual(rows.map(({ hsn, gstPercent, lineTax }) =>
    ({ hsn, gstPercent, lineTax })), [
    { hsn: '1006', gstPercent: 18, lineTax: 216 },
    { hsn: '0405', gstPercent: 18, lineTax: 144 }
  ]);

  const html = invoice.render(order);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹360\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹2124\.00/);
  assert.match(html, /Invoice computed total \(₹2124\.00\) differs from Order Ledger recorded total \(₹1994\.30\) by \+₹129\.70/);
});

test('invoice uses an explicit GST rate stored as a whole percentage', () => {
  const order = billedOrder([{ name: 'Ghee', price: 100, qty: 1, gstRate: 12 }]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, 12);
  assert.equal(figures.tax, 12);
  assert.equal(figures.total, order.total);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('CURRENT BEHAVIOUR: invoice and checkout round GST at different stages', () => {
  const order = billedOrder([
    { name: 'Item A', price: 0.03, qty: 1 },
    { name: 'Item B', price: 0.03, qty: 1 }
  ]);
  const { rows, tax, cgst, sgst, total } = invoice.computeInvoiceFigures(order);

  assert.equal(order.tax, 0.02);
  assert.equal(order.total, 0.08);
  assert.deepEqual(rows.map(row => row.lineTax), [0.01, 0.01]);
  assert.deepEqual({ tax, cgst, sgst, total }, { tax: 0.01, cgst: 0.01, sgst: 0, total: 0.07 });
});

test('CURRENT BEHAVIOUR: reconciliation flags a GST-only mismatch while the invoice shows no notice', () => {
  const order = billedOrder([{ name: 'Item', price: 1000, qty: 1 }], 'SAVE10');
  const cancelled = { ...order, id: 1002, status: 'cancelled' };
  const { rows, ...summary } = reports.getGstReconciliation({ orders: [order, cancelled] });

  assert.deepEqual(summary, { totalChecked: 1, mismatchCount: 1, totalDelta: 0 });
  assert.deepEqual(rows[0], {
    orderId: 1001, date: '15/06/2021', customer: 'Walk-in', coupon: 'SAVE10',
    ledgerSubtotal: 1000, ledgerDiscount: 100, ledgerTax: 162, ledgerTotal: 1062,
    invoiceDiscount: 118, invoiceTax: 180, invoiceTotal: 1062, delta: 0, matched: false
  });
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});
