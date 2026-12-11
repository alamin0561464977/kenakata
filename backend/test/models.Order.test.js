import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Order from '../src/models/Order.js';

test('order items retain a snapshot of product attributes', async () => {
  const order = new Order({
    code: 'KK-1234ABCD',
    user: new mongoose.Types.ObjectId(),
    items: [{
      product: new mongoose.Types.ObjectId(),
      name: 'Cotton shirt',
      quantity: 1,
      unitPrice: 800,
      attributes: { size: 'M', color: 'Blue' },
    }],
    total: 800,
    paymentMethod: 'cod',
    shippingAddress: { recipient: 'Sadia', phone: '01700000000', address: 'Dhaka', district: 'Dhaka' },
  });

  await assert.doesNotReject(order.validate());
  assert.deepEqual(order.items[0].attributes, { size: 'M', color: 'Blue' });
});

test('legacy orders remain valid without the new checkout address fields', async () => {
  const order = new Order({
    code: 'KK-ABCD1234',
    user: new mongoose.Types.ObjectId(),
    items: [{
      product: new mongoose.Types.ObjectId(),
      name: 'Cotton shirt',
      quantity: 1,
      unitPrice: 800,
    }],
    total: 800,
    paymentMethod: 'cod',
    shippingAddress: {
      recipient: 'Sadia',
      phone: '01700000000',
      district: 'Dhaka',
      address: 'Dhanmondi, Dhaka',
    },
  });

  await assert.doesNotReject(order.validate());
});
