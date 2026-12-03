function requiredSmsConfig() {
  const config = {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    fromNumber: process.env.TWILIO_PHONE_NUMBER,
  };
  if (Object.values(config).some((value) => !value)) {
    const error = new Error('Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER to verify phone numbers.');
    error.status = 503;
    throw error;
  }
  return config;
}

export async function sendVerificationSms(phone, code) {
  const { accountSid, authToken, fromNumber } = requiredSmsConfig();
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      To: phone,
      From: fromNumber,
      Body: `Your BazarMax verification code is ${code}. It expires in 10 minutes.`,
    }),
  });
  if (!response.ok) {
    const error = new Error(`SMS verification could not be sent (provider status ${response.status}).`);
    error.status = 503;
    throw error;
  }
}
