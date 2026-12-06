import { Router } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { drawCashback, hashOtp } from '../services/rewards.js';
import { sendDeliveryOtp, sendOrderConfirmation, sendDeliveryThankYou } from '../services/email.js';
import { validateBody, orderBody, deliveryOtpBody } from '../middleware/validate.js';

const router = Router();

router.post('/', requireAuth, validateBody(orderBody), async (req, res, next) => {
  try {
    const { items, paymentMethod, shippingAddress } = req.body;
    if (!Array.isArray(items) || items.length === 0 || items.length > 30) return res.status(400).json({ error: 'Add between 1 and 30 order items.' });
    if (!['bkash', 'nagad', 'rocket', 'wallet', 'cod'].includes(paymentMethod)) return res.status(400).json({ error: 'Choose a supported payment method.' });
    if (paymentMethod !== 'cod') return res.status(503).json({ error: 'This payment method is not enabled. No order or payment has been created.' });
    if (!shippingAddress || !['recipient', 'phone', 'address', 'district'].every((key) => typeof shippingAddress[key] === 'string' && shippingAddress[key].trim())) {
      return res.status(400).json({ error: 'A complete shipping address is required.' });
    }
    const quantities = new Map();
    for (const item of items) {
      if (typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
        return res.status(400).json({ error: 'Each item needs a valid product and quantity (1–50).' });
      }
      const productId = item.productId.toLowerCase();
      quantities.set(productId, (quantities.get(productId) || 0) + item.quantity);
    }
    const products = await Product.find({ _id: { $in: [...quantities.keys()] }, visible: true }).lean();
    if (products.length !== quantities.size) return res.status(400).json({ error: 'One or more products are unavailable.' });
    const code = `KK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const otp = crypto.randomInt(100000, 1000000).toString();
    const session = await mongoose.startSession();
    let order;
    try {
      await session.withTransaction(async () => {
        const orderItems = [];
        for (const product of products) {
          const quantity = quantities.get(String(product._id));
          const reserved = await Product.findOneAndUpdate(
            { _id: product._id, visible: true, stock: { $gte: quantity } },
            { $inc: { stock: -quantity } },
            { new: true, session },
          );
          if (!reserved) {
            const error = new Error(`${product.name} no longer has enough stock.`);
            error.status = 409;
            throw error;
          }
          orderItems.push({
            product: reserved._id,
            name: reserved.name,
            quantity,
            unitPrice: activePrice(reserved),
          });
        }
        const total = orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
        [order] = await Order.create([{
          code, user: req.auth.sub, items: orderItems, total, paymentMethod,
          paymentStatus: 'pending', status: 'processing', otpHash: hashOtp(otp), shippingAddress,
        }], { session });
      });
    } finally {
      await session.endSession();
    }
    const customer = await User.findById(req.auth.sub).select('email name');
    if (customer?.email && smtpConfigured()) {
      try {
        await sendDeliveryOtp(customer.email, order.code, otp);
      } catch (emailError) {
        console.error('Delivery OTP email failed:', emailError);
        const rollback = await mongoose.startSession();
        try {
          await rollback.withTransaction(async () => {
            const cancelled = await Order.findOneAndDelete({ _id: order._id, status: 'processing' }).session(rollback);
            if (!cancelled) return;
            for (const item of cancelled.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session: rollback });
          });
        } finally {
          await rollback.endSession();
        }
        return res.status(502).json({ error: 'Could not send the delivery confirmation email. Please try again.' });
      }
      try {
        await sendOrderConfirmation(customer.email, order);
      } catch (emailError) {
        console.error('Order confirmation email failed:', emailError);
      }
    } else {
      const rollback = await mongoose.startSession();
      try {
        await rollback.withTransaction(async () => {
          const cancelled = await Order.findOneAndDelete({ _id: order._id, status: 'processing' }).session(rollback);
          if (!cancelled) return;
          for (const item of cancelled.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session: rollback });
        });
      } finally {
        await rollback.endSession();
      }
      return res.status(503).json({ error: 'Delivery email service is not configured.' });
    }
    return res.status(201).json({ order: publicOrder(order) });
  } catch (error) {
    return next(error);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.auth.sub }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ orders: orders.map(publicOrder) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:code', requireAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ code: req.params.code, user: req.auth.sub }).lean();
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ order: publicOrder(order) });
  } catch (error) {
    return next(error);
  }
});

router.post('/:code/verify-delivery', requireAuth, requireAdmin, validateBody(deliveryOtpBody), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    if (typeof req.body.otp !== 'string' || !/^\d{6}$/.test(req.body.otp)) return res.status(400).json({ error: 'A six-digit delivery OTP is required.' });
    let response;
    await session.withTransaction(async () => {
      const order = await Order.findOne({ code: req.params.code }).select('+otpHash').session(session);
      if (!order) {
        response = { status: 404, body: { error: 'Order not found.' } };
        return;
      }
      if (order.status === 'delivered') {
        response = { status: 409, body: { error: 'This order has already been delivery-verified.' } };
        return;
      }
      if (order.status !== 'out_for_delivery' || !order.otpHash || !safeHashEqual(order.otpHash, hashOtp(req.body.otp))) {
        response = { status: 400, body: { error: 'The order must be out for delivery and the delivery OTP must be valid.' } };
        return;
      }
      const reward = drawCashback(order.total);
      order.status = 'delivered';
      order.deliveredAt = new Date();
      order.cashback = reward;
      order.otpHash = undefined;
      await order.save({ session });
      if (reward > 0) {
        await User.updateOne(
          { _id: order.user },
          {
            $inc: {
              walletBalance: reward,
              'walletBalances.$[wallet].balance': reward,
            },
          },
          { arrayFilters: [{ 'wallet.currency': 'BDT' }], session },
        );
        await WalletTransaction.create([{
          user: order.user, order: order._id, type: 'cashback', amount: reward,
          description: `OTP-verified delivery reward for ${order.code}`,
        }], { session });
      }
      for (const item of order.items) {
        await Product.updateOne({ _id: item.product }, { $inc: { unitsSold: item.quantity } }, { session });
      }
      response = { status: 200, body: { order: publicOrder(order), cashback: reward } };
    });
    if (response.status === 200) {
      try {
        const customer = await User.findById(response.body.order.user).select('email');
        if (customer?.email && smtpConfigured()) {
          await sendDeliveryThankYou(customer.email, response.body.order.code, response.body.cashback);
        }
      } catch (emailError) {
        console.error('Delivery thank-you email failed:', emailError);
      }
    }
    return res.status(response.status).json(response.body);
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
});

function activePrice(product) {
  const sale = product.flashSale;
  if (sale?.active && sale.price < product.price && new Date(sale.startsAt) <= new Date() && new Date(sale.endsAt) > new Date()) return sale.price;
  return product.price;
}

function publicOrder(order) {
  const result = order.toObject ? order.toObject() : { ...order };
  delete result.otpHash;
  return result;
}

function safeHashEqual(actual, expected) {
  const first = Buffer.from(actual, 'hex');
  const second = Buffer.from(expected, 'hex');
  return first.length === second.length && crypto.timingSafeEqual(first, second);
}

function smtpConfigured() {
  return Boolean(process.env.SENDGRID_SMTP_HOST && process.env.SENDGRID_SMTP_USER && process.env.SENDGRID_SMTP_PASS);
}

export default router;
