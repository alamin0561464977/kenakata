import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Check, CircleCheck, Clock3, X } from 'lucide-react';
import { formatPrice } from '../data';
import { apiRequest } from '../api';
import { normalizeBangladeshPhone, validateCheckoutFields } from '../checkoutValidation';

function BrandLoadingIndicator({ label }) {
  return <span className="brand-loading-indicator">
    <img src="/logo.svg" alt="" aria-hidden="true" />
    <span>{label}</span>
  </span>;
}

function CheckoutTotals({ subtotal, deliveryCharge, total }) {
  return <dl className="checkout-totals">
    <div><dt>পণ্যের উপমোট</dt><dd>{formatPrice(subtotal)}</dd></div>
    <div><dt>ডেলিভারি চার্জ</dt><dd>{formatPrice(deliveryCharge)}</dd></div>
    <div className="checkout-total-final"><dt>সর্বমোট</dt><dd>{formatPrice(total)}</dd></div>
  </dl>;
}

export function CheckoutFlow({ cart, subtotal, settings, settingsLoading, settingsError, token, user, onClose, onSignIn, onComplete, onError, onRefreshCart }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);
  const [fields, setFields] = useState({
    recipient: user?.name || '',
    phone: user?.phone || '',
    district: '',
    thana: '',
    village: '',
    road: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const paymentMethods = settings?.paymentMethods || [];
  const [paymentMethod, setPaymentMethod] = useState(paymentMethods[0] || 'cod');
  const deliveryCharge = settings?.deliveryCharge || 0;
  const total = subtotal + deliveryCharge;

  useEffect(() => {
    if (paymentMethods.length && !paymentMethods.includes(paymentMethod)) setPaymentMethod(paymentMethods[0]);
  }, [paymentMethods, paymentMethod]);

  const updateField = (name, value) => {
    const updated = { ...fields, [name]: value };
    setFields(updated);
    if (fieldErrors[name]) setFieldErrors(validateCheckoutFields(updated));
  };
  const validateDetails = () => {
    const errors = validateCheckoutFields(fields);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError('লাল চিহ্নিত তথ্যগুলো ঠিক করে আবার চেষ্টা করুন।');
      return false;
    }
    setError('');
    return true;
  };
  const proceedToPayment = (event) => {
    event.preventDefault();
    if (validateDetails()) setStep(3);
  };
  const submit = async () => {
    if (!token) return onSignIn();
    if (settingsLoading || settingsError || !paymentMethods.includes(paymentMethod)) {
      setError('ডেলিভারি ও পেমেন্টের তথ্য পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।');
      return;
    }
    const validationErrors = validateCheckoutFields(fields);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length) {
      setStep(2);
      setError('প্রাপকের তথ্যগুলো ঠিক করে আবার চেষ্টা করুন।');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/orders', {
        method: 'POST',
        token,
        body: JSON.stringify({
          items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
          paymentMethod,
          expectedTotal: total,
          shippingAddress: { ...fields, phone: normalizeBangladeshPhone(fields.phone) },
        }),
      });
      if (paymentMethod === 'bkash') {
        if (!result.paymentUrl) throw new Error('bKash পেমেন্ট পেজ চালু করা যায়নি।');
        window.location.assign(result.paymentUrl);
        return;
      }
      onComplete(result.order);
    } catch (requestError) {
      if (requestError.response?.status === 409) {
        try {
          await onRefreshCart();
        } catch (refreshError) {
          onError(refreshError.message);
        }
      }
      const message = requestError.response?.status === 409
        ? 'পণ্যের দাম বা ডেলিভারি চার্জ পরিবর্তিত হয়েছে। কার্টের মোট দেখে আবার চেষ্টা করুন।'
        : requestError.response?.status === 503
          ? 'এই মুহূর্তে নির্বাচিত পেমেন্ট পদ্ধতি চালু নেই। অন্য পদ্ধতি বেছে নিন।'
          : requestError.response?.status === 400
            ? 'প্রাপকের তথ্য যাচাই করে আবার চেষ্টা করুন।'
            : 'অর্ডার জমা দেওয়া যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
      setError(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  };
  const labels = {
    recipient: 'প্রাপকের নাম',
    phone: 'মোবাইল নম্বর',
    district: 'জেলা',
    thana: 'থানা',
    village: 'গ্রাম বা এলাকা',
    road: 'রোড ও বাসার বিস্তারিত ঠিকানা',
  };

  return <motion.div className="overlay modal-overlay" lang="bn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <motion.div className="checkout-modal" lang="bn" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
        <button className="modal-close icon-button" type="button" onClick={onClose} aria-label="চেকআউট বন্ধ করুন"><X size={19} /></button>
        <div className="eyebrow"><span /> নিরাপদ চেকআউট</div>
        <h2>অর্ডার সম্পন্ন করুন</h2>
        <ol className="checkout-stepper" aria-label="চেকআউটের ধাপ">
          {['কার্ট', 'প্রাপকের তথ্য', 'পেমেন্ট'].map((label, index) => <li className={step === index + 1 ? 'active' : step > index + 1 ? 'complete' : ''} key={label}><span>{step > index + 1 ? <Check size={13} /> : index + 1}</span>{label}</li>)}
        </ol>
        {settingsLoading && <div className="checkout-loading" role="status"><BrandLoadingIndicator label="ডেলিভারি ও পেমেন্টের তথ্য লোড হচ্ছে…" /></div>}
        {settingsError && <p className="checkout-inline-error" role="alert">ডেলিভারি ও পেমেন্টের তথ্য পাওয়া যায়নি। পরে আবার চেষ্টা করুন।</p>}
        {!settingsLoading && !settingsError && step === 1 && <>
          <h3 className="checkout-step-title">আপনার কার্ট</h3>
          <div className="checkout-item-list">{cart.map((item) => <div key={item.id}><span>{item.name} × {item.quantity}</span><b>{formatPrice(item.price * item.quantity)}</b></div>)}</div>
          <CheckoutTotals subtotal={subtotal} deliveryCharge={deliveryCharge} total={total} />
          <button className="button button-dark checkout-primary" type="button" onClick={() => { setError(''); setStep(2); }}>প্রাপকের তথ্য দিন <ArrowRight size={15} /></button>
        </>}
        {!settingsLoading && !settingsError && step === 2 && <>
          <h3 className="checkout-step-title">ডেলিভারির তথ্য</h3>
          <p className="checkout-step-copy">সঠিক ঠিকানা ও বাংলাদেশি মোবাইল নম্বর লিখুন।</p>
          <form className="checkout-fields" onSubmit={proceedToPayment} noValidate>
            {Object.entries(labels).map(([name, label]) => <label className={fieldErrors[name] ? 'has-error' : ''} key={name}>
              <span>{label}</span>
              <input
                name={name}
                type={name === 'phone' ? 'tel' : 'text'}
                inputMode={name === 'phone' ? 'tel' : undefined}
                autoComplete={{
                  recipient: 'name',
                  phone: 'tel',
                  district: 'address-level1',
                  thana: 'address-level2',
                  village: 'address-level3',
                  road: 'street-address',
                }[name]}
                value={fields[name]}
                maxLength={name === 'recipient' ? 100 : name === 'phone' ? 20 : name === 'road' ? 200 : 120}
                aria-invalid={Boolean(fieldErrors[name])}
                aria-describedby={fieldErrors[name] ? `${name}-error` : undefined}
                onChange={(event) => updateField(name, event.target.value)}
                onBlur={() => {
                  if (!fields[name].trim() || (name === 'phone' && !normalizeBangladeshPhone(fields.phone))) {
                    setFieldErrors(validateCheckoutFields(fields));
                  }
                }}
                required
              />
              {fieldErrors[name] && <small id={`${name}-error`} role="alert">{fieldErrors[name]}</small>}
            </label>)}
            {error && <p className="checkout-inline-error" role="alert">{error}</p>}
            <div className="checkout-step-actions">
              <button className="button button-outline" type="button" onClick={() => { setStep(1); setError(''); }}>কার্টে ফিরে যান</button>
              <button className="button button-dark" type="submit">পেমেন্টে এগিয়ে যান <ArrowRight size={15} /></button>
            </div>
          </form>
        </>}
        {!settingsLoading && !settingsError && step === 3 && <>
          <h3 className="checkout-step-title">অর্ডার ও পেমেন্ট নিশ্চিত করুন</h3>
          <div className="checkout-address-preview"><b>{fields.recipient}</b><span>{fields.phone}</span><span>{[fields.road, fields.village, fields.thana, fields.district].filter(Boolean).join(', ')}</span></div>
          <CheckoutTotals subtotal={subtotal} deliveryCharge={deliveryCharge} total={total} />
          <fieldset className="checkout-payment-options">
            <legend>পেমেন্ট পদ্ধতি বেছে নিন</legend>
            {paymentMethods.includes('cod') && <label><input type="radio" name="paymentMethod" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /><span><b>ক্যাশ অন ডেলিভারি</b><small>পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন</small></span></label>}
            {paymentMethods.includes('bkash') && <label><input type="radio" name="paymentMethod" value="bkash" checked={paymentMethod === 'bkash'} onChange={() => setPaymentMethod('bkash')} /><span><b>bKash</b><small>নিরাপদ পেমেন্টের জন্য bKash-এ যাবেন</small></span></label>}
          </fieldset>
          {error && <p className="checkout-inline-error" role="alert">{error}</p>}
          {!token && <p className="checkout-step-copy">অর্ডার দিতে আপনার অ্যাকাউন্টে সাইন ইন করুন।</p>}
          <div className="checkout-step-actions">
            <button className="button button-outline" type="button" onClick={() => { setStep(2); setError(''); }}>তথ্য পরিবর্তন করুন</button>
            <button className="button button-dark" type="button" onClick={submit} disabled={busy || !paymentMethods.includes(paymentMethod)}>
              {busy ? 'অর্ডার যাচাই হচ্ছে…' : token ? `অর্ডার নিশ্চিত করুন · ${formatPrice(total)}` : 'সাইন ইন করুন'}
            </button>
          </div>
        </>}
      </motion.div>
  </motion.div>;
}

export function OrderSuccessPage({ token, code, paymentState, initialOrder, onClearCart, onTrackOrders, onContinueShopping, onSignIn }) {
  const orderQuery = useQuery({
    queryKey: ['order-success', code],
    queryFn: async () => (await apiRequest(`/orders/${encodeURIComponent(code)}`, { token })).order,
    enabled: Boolean(code && token && initialOrder?.code !== code),
    retry: 2,
    refetchInterval: (query) => query.state.data?.paymentStatus === 'pending' && paymentState === 'pending' ? 2500 : false,
  });
  const order = initialOrder?.code === code ? initialOrder : orderQuery.data;
  const successful = order?.paymentMethod === 'cod'
    ? order.status === 'processing'
    : order?.paymentMethod === 'bkash' && order.paymentStatus === 'paid';
  useEffect(() => {
    if (successful && order.paymentMethod === 'bkash') onClearCart();
  }, [onClearCart, order?.paymentMethod, successful]);

  const failed = paymentState === 'failed' || order?.paymentStatus === 'failed' || order?.status === 'cancelled';
  return <section className="order-success-page" aria-live="polite">
    <div className={`order-success-mark ${successful ? 'is-success' : failed ? 'is-failed' : 'is-pending'}`}>
      {successful ? <CircleCheck size={30} /> : failed ? <X size={28} /> : <Clock3 size={28} />}
    </div>
    <span className="eyebrow"><span /> {successful ? 'অর্ডার নিশ্চিত' : failed ? 'পেমেন্ট সম্পন্ন হয়নি' : 'পেমেন্ট যাচাই চলছে'}</span>
    <h1>{successful ? 'ধন্যবাদ, আপনার অর্ডারটি নিশ্চিত হয়েছে।' : failed ? 'পেমেন্ট সম্পন্ন হয়নি।' : 'আপনার পেমেন্ট যাচাই করা হচ্ছে।'}</h1>
    <p>{successful
      ? 'অর্ডারের সারাংশ নিচে দেখুন। ডেলিভারি আপডেট আপনার ইমেইলে পাঠানো হবে।'
      : failed ? 'কোনো টাকা কাটা হলে অর্ডার নম্বরসহ সহায়তা কেন্দ্রে যোগাযোগ করুন। কার্টের পণ্যগুলো আপনার সেশনেই থাকবে।'
        : 'বিক্রেতার কাছ থেকে নিশ্চিত উত্তর না আসা পর্যন্ত অর্ডারটি পেইড হিসেবে ধরা হবে না।'}</p>
    {order && <div className="order-success-summary">
      <div className="order-success-code"><span>অর্ডার নম্বর</span><b>{order.code}</b></div>
      <div className="checkout-item-list">{order.items.map((item, index) => <div key={`${item.product}-${index}`}><span>{item.name} × {item.quantity}</span><b>{formatPrice(item.unitPrice * item.quantity)}</b></div>)}</div>
      <CheckoutTotals
        subtotal={order.subtotal ?? order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)}
        deliveryCharge={order.deliveryCharge || 0}
        total={order.total}
      />
      <div className="order-success-payment"><span>পেমেন্ট পদ্ধতি</span><b>{order.paymentMethod === 'bkash' ? 'bKash' : 'ক্যাশ অন ডেলিভারি'}</b></div>
    </div>}
    {orderQuery.isLoading && !order && <div className="checkout-loading" role="status"><BrandLoadingIndicator label="অর্ডারের তথ্য আনা হচ্ছে…" /></div>}
    {orderQuery.error && !order && <p className="checkout-inline-error" role="alert">অর্ডারের তথ্য আনা যায়নি। অর্ডার নম্বর দিয়ে আপনার অর্ডার তালিকা দেখুন।</p>}
    {!token && <button className="button button-outline" type="button" onClick={onSignIn}>অর্ডারের তথ্য দেখতে সাইন ইন করুন</button>}
    <div className="order-success-actions">
      <button className="button button-outline" type="button" onClick={onContinueShopping}>কেনাকাটা চালিয়ে যান</button>
      <button className="button button-dark" type="button" onClick={onTrackOrders}>আমার অর্ডার দেখুন <ArrowRight size={15} /></button>
    </div>
  </section>;
}
