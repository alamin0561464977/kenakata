import { Router } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';
import CheckoutConfig from '../models/CheckoutConfig.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { drawCashback, hashOtp } from '../services/rewards.js';
import { isEmailConfigured, sendDeliveryOtp, sendOrderConfirmation, sendDeliveryThankYou } from '../services/email.js';
import { normalizeBangladeshPhone } from '../services/userVerification.js';
import { createBkashPayment, executeBkashPayment, queryBkashPayment, bkashPublicSiteUrl, isBkashConfigured } from '../services/bkash.js';
import { DEFAULT_CHECKOUT_SETTINGS, normalizeCheckoutSettings } from '../services/checkoutSettings.js';
import { validateBody, orderBody, deliveryOtpBody } from '../middleware/validate.js';

const router = Router();

router.post('/', requireAuth, validateBody(orderBody), async (req, res, next) => {
  try {
    const { items, paymentMethod, shippingAddress, expectedTotal } = req.body;
    const storedConfig = await CheckoutConfig.findOne({ key: 'checkout' }).lean();
    const settings = normalizeCheckoutSettings(storedConfig || DEFAULT_CHECKOUT_SETTINGS);
    if (paymentMethod === 'cod' && !settings.codEnabled) {
      return res.status(409).json({ error: 'ক্যাশ অন ডেলিভারি বর্তমানে চালু নেই।' });
    }
    if (paymentMethod === 'bkash' && (!settings.bkashEnabled || !isBkashConfigured())) {
      return res.status(503).json({ error: 'bKash অনলাইন পেমেন্ট বর্তমানে চালু নেই।' });
    }
    if (!['cod', 'bkash'].includes(paymentMethod)) {
      return res.status(503).json({ error: 'এই পেমেন্ট পদ্ধতিটি বর্তমানে চালু নেই।' });
    }
    const customer = await User.findById(req.auth.sub).select('email name');
    if (!customer?.email || !isEmailConfigured()) {
      return res.status(503).json({ error: 'অর্ডার নিশ্চিত করতে ইমেইল সেবা চালু থাকা প্রয়োজন।' });
    }
    const phone = normalizeBangladeshPhone(shippingAddress.phone);
    if (!phone) return res.status(400).json({ error: 'বাংলাদেশের বৈধ মোবাইল নম্বর দিন (01XXXXXXXXX)।' });
    const deliveryAddress = {
      ...shippingAddress,
      phone,
      address: [shippingAddress.thana, shippingAddress.village, shippingAddress.road].join(', '),
    };
    const quantities = new Map();
    for (const item of items) {
      if (typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) {
        return res.status(400).json({ error: 'পণ্যের পরিমাণ ১ থেকে ৫০-এর মধ্যে দিন।' });
      }
      const productId = item.productId.toLowerCase();
      quantities.set(productId, (quantities.get(productId) || 0) + item.quantity);
    }
    const products = await Product.find({ _id: { $in: [...quantities.keys()] }, visible: true }).lean();
    if (products.length !== quantities.size) return res.status(400).json({ error: 'এক বা একাধিক পণ্য আর পাওয়া যাচ্ছে না।' });
    const code = `KK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const otp = crypto.randomInt(100000, 1000000).toString();
    const session = await mongoose.startSession();
    let order;
    const subtotal = products.reduce((sum, product) => sum + activePrice(product) * quantities.get(String(product._id)), 0);
    const deliveryCharge = settings.deliveryChargeEnabled ? settings.deliveryCharge : 0;
    const total = subtotal + deliveryCharge;
    if (expectedTotal !== undefined && expectedTotal !== total) {
      await session.endSession();
      return res.status(409).json({ error: 'পণ্যের দাম বা ডেলিভারি চার্জ পরিবর্তিত হয়েছে। নতুন মোট দেখে আবার চেষ্টা করুন।' });
    }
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
            const error = new Error(`${product.name} পণ্যটির পর্যাপ্ত স্টক নেই।`);
            error.status = 409;
            throw error;
          }
          orderItems.push({
            product: reserved._id,
            name: reserved.name,
            quantity,
            unitPrice: activePrice(reserved),
            attributes: reserved.attributes || {},
          });
        }
        [order] = await Order.create([{
          code,
          user: req.auth.sub,
          items: orderItems,
          subtotal,
          deliveryCharge,
          total,
          paymentMethod,
          paymentStatus: 'pending',
          status: paymentMethod === 'cod' ? 'processing' : 'pending_payment',
          otpHash: hashOtp(otp),
          shippingAddress: deliveryAddress,
        }], { session });
      });
    } finally {
      await session.endSession();
    }
    if (paymentMethod === 'bkash') {
      try {
        const payment = await createBkashPayment({ amount: total, orderCode: order.code });
        order.paymentId = payment.paymentId;
        await order.save();
        return res.status(201).json({ order: publicOrder(order), paymentUrl: payment.paymentUrl });
      } catch (paymentError) {
        await deleteOrderAndRestoreStock(order._id);
        console.error('bKash payment initialization failed:', paymentError.message);
        return res.status(503).json({ error: 'bKash পেমেন্ট শুরু করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
      }
    }

    try {
      await sendDeliveryOtp(customer.email, order.code, otp);
    } catch (emailError) {
      console.error('Delivery OTP email failed:', emailError);
      await deleteOrderAndRestoreStock(order._id);
      return res.status(502).json({ error: 'ডেলিভারি যাচাইকরণ কোড পাঠানো যায়নি। আবার চেষ্টা করুন।' });
    }
    try {
      await sendOrderConfirmation(customer.email, order);
    } catch (emailError) {
      console.error('Order confirmation email failed:', emailError);
    }
    return res.status(201).json({ order: publicOrder(order) });
  } catch (error) {
    return next(error);
  }
});

router.get('/bkash/callback', async (req, res, next) => {
  const orderCode = typeof req.query.orderCode === 'string' ? req.query.orderCode : '';
  const paymentId = typeof req.query.paymentID === 'string'
    ? req.query.paymentID
    : typeof req.query.paymentId === 'string' ? req.query.paymentId : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (!/^KK-[A-F0-9]{8}$/.test(orderCode) || !paymentId) {
    return res.status(400).send('Invalid bKash payment callback.');
  }
  try {
    const order = await Order.findOne({ code: orderCode }).select('+paymentId +otpHash');
    if (!order || order.paymentId !== paymentId) {
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: orderCode, payment: 'failed' }));
    }
    if (order.paymentStatus === 'paid' && order.status === 'processing') {
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code }));
    }
    if (order.status !== 'pending_payment' || order.paymentStatus !== 'pending') {
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'failed' }));
    }
    if (status !== 'success') {
      await cancelPendingOnlineOrder(order, 'failed');
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'failed' }));
    }

    let paymentResult;
    try {
      paymentResult = await executeBkashPayment(paymentId);
    } catch (executeError) {
      try {
        paymentResult = await queryBkashPayment(paymentId);
      } catch (queryError) {
        console.error('bKash payment status could not be verified:', queryError.message);
        return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'pending' }));
      }
      if (paymentResult.transactionStatus !== 'Completed') {
        console.error('bKash payment execution could not be verified:', executeError.message);
        return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'pending' }));
      }
    }
    if (paymentResult.transactionStatus !== 'Completed') {
      try {
        paymentResult = await queryBkashPayment(paymentId);
      } catch (queryError) {
        console.error('bKash payment status could not be verified:', queryError.message);
        return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'pending' }));
      }
      if (paymentResult.transactionStatus !== 'Completed') {
        return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'pending' }));
      }
    }
    if (!isVerifiedBkashPayment(paymentResult, order, paymentId)) {
      console.error('bKash returned payment details that do not match the order.');
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code, payment: 'pending' }));
    }
    const completed = await completeOnlineOrder(order, paymentResult);
    await sendPaidOrderEmails(order.user, completed.order, completed.otp);
    return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: order.code }));
  } catch (error) {
    console.error('bKash callback processing failed:', error.message);
    if (/^KK-[A-F0-9]{8}$/.test(orderCode)) {
      return res.redirect(303, bkashPublicSiteUrl('/order-success', { code: orderCode, payment: 'pending' }));
    }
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
        if (customer?.email && isEmailConfigured()) {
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

async function deleteOrderAndRestoreStock(orderId) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOneAndDelete({
        _id: orderId,
        paymentStatus: 'pending',
        status: { $in: ['processing', 'pending_payment'] },
      }).session(session);
      if (!order) return;
      for (const item of order.items) {
        await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
}

async function cancelPendingOnlineOrder(order, paymentStatus) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const current = await Order.findOne({
        _id: order._id,
        paymentId: order.paymentId,
        paymentStatus: 'pending',
        status: 'pending_payment',
      }).session(session);
      if (!current) return;
      current.paymentStatus = paymentStatus;
      current.status = 'cancelled';
      await current.save({ session });
      for (const item of current.items) {
        await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
}

function isVerifiedBkashPayment(payment, order, paymentId) {
  const invoice = payment.merchantInvoiceNumber || payment.merchantInvoice;
  return payment.paymentId === paymentId
    && payment.transactionStatus === 'Completed'
    && Number(payment.amount).toFixed(2) === Number(order.total).toFixed(2)
    && payment.currency === 'BDT'
    && payment.intent === 'sale'
    && invoice === order.code;
}

async function completeOnlineOrder(order, payment) {
  const session = await mongoose.startSession();
  const otp = crypto.randomInt(100000, 1000000).toString();
  let updated;
  let shouldNotify = false;
  try {
    await session.withTransaction(async () => {
      const current = await Order.findOne({
        _id: order._id,
        paymentId: order.paymentId,
        paymentStatus: 'pending',
        status: 'pending_payment',
      }).select('+paymentId +otpHash').session(session);
      if (!current) {
        const existing = await Order.findById(order._id).select('+paymentId +otpHash').session(session);
        if (existing?.paymentStatus === 'paid' && existing.paymentId === order.paymentId) {
          updated = existing;
          return;
        }
        const error = new Error('The bKash payment no longer matches a pending order.');
        error.status = 409;
        throw error;
      }
      current.paymentStatus = 'paid';
      current.paidAt = new Date();
      current.paymentTransactionId = payment.trxId;
      current.otpHash = hashOtp(otp);
      current.status = 'processing';
      await current.save({ session });
      updated = current;
      shouldNotify = true;
    });
  } finally {
    await session.endSession();
  }
  return { order: updated, otp: shouldNotify ? otp : null };
}

async function sendPaidOrderEmails(userId, order, otp) {
  if (!otp) return;
  const customer = await User.findById(userId).select('email');
  if (!customer?.email || !isEmailConfigured()) {
    console.error(`Paid order ${order.code} was verified, but delivery email is not configured.`);
    return;
  }
  try {
    await sendDeliveryOtp(customer.email, order.code, otp);
  } catch (emailError) {
    console.error('Paid order delivery OTP email failed:', emailError);
  }
  try {
    await sendOrderConfirmation(customer.email, order);
  } catch (emailError) {
    console.error('Paid order confirmation email failed:', emailError);
  }
}

function publicOrder(order) {
  const result = order.toObject ? order.toObject() : { ...order };
  delete result.otpHash;
  delete result.paymentId;
  delete result.paymentTransactionId;
  return result;
}

function safeHashEqual(actual, expected) {
  const first = Buffer.from(actual, 'hex');
  const second = Buffer.from(expected, 'hex');
  return first.length === second.length && crypto.timingSafeEqual(first, second);
}

export default router;
