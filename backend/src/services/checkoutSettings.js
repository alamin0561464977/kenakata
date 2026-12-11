export const DEFAULT_CHECKOUT_SETTINGS = Object.freeze({
  deliveryChargeEnabled: false,
  deliveryCharge: 0,
  codEnabled: true,
  bkashEnabled: false,
});

export function normalizeCheckoutSettings(value = {}) {
  const deliveryCharge = Number(value.deliveryCharge);
  return {
    deliveryChargeEnabled: value.deliveryChargeEnabled === true,
    deliveryCharge: Number.isFinite(deliveryCharge) && deliveryCharge >= 0 ? Math.floor(deliveryCharge) : 0,
    codEnabled: value.codEnabled !== false,
    bkashEnabled: value.bkashEnabled === true,
  };
}

export function publicCheckoutSettings(value, bkashConfigured) {
  const settings = normalizeCheckoutSettings(value);
  return {
    deliveryChargeEnabled: settings.deliveryChargeEnabled,
    deliveryCharge: settings.deliveryChargeEnabled ? settings.deliveryCharge : 0,
    paymentMethods: [
      ...(settings.codEnabled ? ['cod'] : []),
      ...(settings.bkashEnabled && bkashConfigured ? ['bkash'] : []),
    ],
  };
}
