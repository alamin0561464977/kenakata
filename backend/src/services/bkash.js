const SANDBOX_API_URL = 'https://tokenized.sandbox.bka.sh/v2/tokenized-checkout';
const ALLOWED_API_HOSTS = new Set(['tokenized.sandbox.bka.sh', 'tokenized.pay.bka.sh']);
const ALLOWED_PAYMENT_HOSTS = new Set(['sandbox.payment.bkash.com', 'payment.bkash.com']);
let tokenCache = null;
let tokenRequest = null;

function configuration(environment = process.env) {
  const apiUrl = environment.BKASH_BASE_URL || SANDBOX_API_URL;
  let api;
  let callbackOrigin;
  let siteOrigin;
  try {
    api = new URL(apiUrl);
    callbackOrigin = new URL(environment.PUBLIC_API_URL || '');
    siteOrigin = new URL(environment.PUBLIC_SITE_URL || '');
  } catch {
    return null;
  }
  if (api.protocol !== 'https:' || !ALLOWED_API_HOSTS.has(api.hostname)
    || api.pathname.replace(/\/+$/, '') !== '/v2/tokenized-checkout' || api.search || api.hash
    || callbackOrigin.protocol !== 'https:' || siteOrigin.protocol !== 'https:') return null;
  const credentials = [
    environment.BKASH_APP_KEY,
    environment.BKASH_APP_SECRET,
    environment.BKASH_USERNAME,
    environment.BKASH_PASSWORD,
  ];
  if (credentials.some((value) => !value?.trim())) return null;
  return {
    apiUrl: api.toString().replace(/\/+$/, ''),
    apiKey: environment.BKASH_APP_KEY,
    appSecret: environment.BKASH_APP_SECRET,
    username: environment.BKASH_USERNAME,
    password: environment.BKASH_PASSWORD,
    callbackOrigin: callbackOrigin.origin,
    siteOrigin: siteOrigin.origin,
  };
}

export function isBkashConfigured(environment = process.env) {
  return configuration(environment) !== null;
}

async function postJson(config, path, headers, body) {
  let response;
  try {
    response = await fetch(`${config.apiUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch (cause) {
    const error = new Error('Could not connect to the bKash payment service.');
    error.status = 503;
    error.cause = cause;
    throw error;
  }

  let payload;
  try {
    payload = await response.json();
  } catch (cause) {
    const error = new Error('The bKash payment service returned an unreadable response.');
    error.status = 503;
    error.cause = cause;
    throw error;
  }
  if (!response.ok || payload.statusCode && payload.statusCode !== '0000' || payload.externalCode) {
    const message = payload.statusMessage || payload.errorMessageEn || 'bKash could not process the payment request.';
    const error = new Error(message);
    error.status = 503;
    throw error;
  }
  return payload;
}

async function getAccessToken(config) {
  const cacheKey = `${config.apiUrl}:${config.apiKey}:${config.appSecret}:${config.username}:${config.password}`;
  if (tokenCache?.cacheKey === cacheKey && tokenCache.expiresAt > Date.now()) return tokenCache.value;
  if (tokenRequest?.cacheKey === cacheKey) return tokenRequest.promise;
  const promise = (async () => {
    const payload = await postJson(config, '/auth/grant-token', {
      username: config.username,
      password: config.password,
    }, {
      app_key: config.apiKey,
      app_secret: config.appSecret,
    });
    if (typeof payload.id_token !== 'string' || !payload.id_token) {
      const error = new Error('bKash did not return an authorization token.');
      error.status = 503;
      throw error;
    }
    const lifetime = Math.max(60, Number(payload.expires_in) || 3600);
    tokenCache = {
      cacheKey,
      value: payload.id_token,
      expiresAt: Date.now() + Math.max(30, lifetime - 60) * 1000,
    };
    return tokenCache.value;
  })();
  tokenRequest = { cacheKey, promise };
  try {
    return await promise;
  } finally {
    if (tokenRequest?.promise === promise) tokenRequest = null;
  }
}

async function authorizedPost(config, path, body) {
  const accessToken = await getAccessToken(config);
  return postJson(config, path, {
    Authorization: accessToken,
    'X-App-Key': config.apiKey,
  }, body);
}

export async function createBkashPayment({ amount, orderCode }) {
  const config = configuration();
  if (!config) {
    const error = new Error('bKash online payment is not configured.');
    error.status = 503;
    throw error;
  }
  const callbackURL = new URL('/api/orders/bkash/callback', config.callbackOrigin);
  callbackURL.searchParams.set('orderCode', orderCode);
  const payload = await authorizedPost(config, '/payment/create', {
    payerReference: orderCode,
    callbackURL: callbackURL.toString(),
    amount: Number(amount).toFixed(2),
    currency: 'BDT',
    intent: 'sale',
    merchantInvoiceNumber: orderCode,
  });
  let paymentUrl;
  try {
    paymentUrl = new URL(payload.bKashURL);
  } catch {
    const error = new Error('bKash did not return a valid payment page.');
    error.status = 503;
    throw error;
  }
  if (paymentUrl.protocol !== 'https:' || !ALLOWED_PAYMENT_HOSTS.has(paymentUrl.hostname)
    || typeof payload.paymentId !== 'string' || !payload.paymentId) {
    const error = new Error('bKash returned an unexpected payment response.');
    error.status = 503;
    throw error;
  }
  return { paymentId: payload.paymentId, paymentUrl: paymentUrl.toString() };
}

export async function executeBkashPayment(paymentId) {
  const config = configuration();
  if (!config) {
    const error = new Error('bKash online payment is not configured.');
    error.status = 503;
    throw error;
  }
  return authorizedPost(config, '/payment/execute', { paymentId });
}

export async function queryBkashPayment(paymentId) {
  const config = configuration();
  if (!config) {
    const error = new Error('bKash online payment is not configured.');
    error.status = 503;
    throw error;
  }
  return authorizedPost(config, '/query/payment', { paymentId });
}

export function bkashPublicSiteUrl(pathname, query = {}) {
  const config = configuration();
  if (!config) {
    const error = new Error('bKash online payment is not configured.');
    error.status = 503;
    throw error;
  }
  const url = new URL(pathname, config.siteOrigin);
  Object.entries(query).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  return url.toString();
}
