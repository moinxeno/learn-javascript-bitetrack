/**
 * Tests for the pure templates in src/ui/checkoutView.js and src/ui/historyView.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkoutTemplate } from '../src/ui/checkoutView.js';
import { formatDateTime, historyTemplate } from '../src/ui/historyView.js';

const NBSP = ' ';

describe('checkoutTemplate', () => {
  it('renders nothing for an empty cart', () => {
    assert.equal(checkoutTemplate({ status: 'idle', error: null }, 0, true), '');
  });

  it('shows the amount on the pay button', () => {
    const html = checkoutTemplate({ status: 'idle', error: null }, 1629, false);
    assert.ok(html.includes(`Pay 16,29${NBSP}€`));
    assert.ok(html.includes('data-action="pay"'));
    assert.ok(!html.includes('aria-disabled'));
  });

  it('marks the button as busy while processing, without disabling it', () => {
    const html = checkoutTemplate({ status: 'processing', error: null }, 1629, false);
    assert.ok(html.includes('aria-disabled="true"'));
    assert.ok(!html.includes(' disabled'));
    assert.ok(html.includes('Processing payment'));
  });

  it('shows the (escaped) error after a failed payment', () => {
    const html = checkoutTemplate({ status: 'failed', error: 'Declined <b>now</b>' }, 990, false);
    assert.ok(html.includes('Declined &lt;b&gt;now&lt;/b&gt;'));
    assert.ok(html.includes(`Pay 9,90${NBSP}€`));
  });
});

describe('historyTemplate', () => {
  /** @type {import('../src/domain/orders.js').Order} */
  const order = {
    id: 'TX-TEST0001',
    paidAt: '2026-11-22T12:00:00.000Z',
    lines: [
      { itemId: 'burger-classic', name: 'Classic Smash Burger', quantity: 2, lineTotalCents: 1980 },
      { itemId: 'drink-cola', name: 'Cola 0.33 l', quantity: 1, lineTotalCents: 290 },
    ],
    itemCount: 3,
    subtotalCents: 2270,
    discountCents: 0,
    totalCents: 2270,
  };

  it('says so when there are no orders', () => {
    assert.match(historyTemplate([]), /No orders yet today/);
  });

  it('shows a summary and one list item per order', () => {
    const html = historyTemplate([order, { ...order, id: 'TX-TEST0002' }]);
    assert.ok(html.includes('2 orders · 6 items'));
    assert.ok(html.includes(`45,40${NBSP}€`)); // 2 × 2270
    assert.equal(html.match(/<li class="order">/g)?.length, 2);
  });

  it('lists the newest order first', () => {
    const html = historyTemplate([order, { ...order, id: 'TX-NEWEST' }]);
    assert.ok(html.indexOf('TX-NEWEST') < html.indexOf('TX-TEST0001'));
  });

  it('shows the lines and a machine-readable time', () => {
    const html = historyTemplate([order]);
    assert.ok(html.includes('2 × Classic Smash Burger, 1 × Cola 0.33 l'));
    assert.ok(html.includes('<time datetime="2026-11-22T12:00:00.000Z">'));
  });

  it('escapes names that come from storage', () => {
    const tampered = { ...order, lines: [{ ...order.lines[0], name: '<img src=x onerror=alert(1)>' }] };
    assert.ok(!historyTemplate([tampered]).includes('<img'));
  });
});

describe('formatDateTime', () => {
  it('formats an ISO timestamp the German way', () => {
    // The hour depends on the time zone of the machine, so we check the date part only.
    assert.match(formatDateTime('2026-11-22T12:00:00.000Z'), /^22\.11\.26, \d{2}:\d{2}$/);
  });
});
