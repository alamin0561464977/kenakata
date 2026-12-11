const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

export function normalizeBangladeshPhone(value) {
  const ascii = String(value || '').replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
  const compact = ascii.replace(/[\s()-]/g, '');
  if (/^01[3-9]\d{8}$/.test(compact)) return `+88${compact}`;
  if (/^8801[3-9]\d{8}$/.test(compact)) return `+${compact}`;
  if (/^\+8801[3-9]\d{8}$/.test(compact)) return compact;
  return null;
}

export function validateCheckoutFields(fields) {
  const errors = {};
  if (!fields.recipient.trim()) errors.recipient = 'প্রাপকের নাম লিখুন।';
  if (!normalizeBangladeshPhone(fields.phone)) errors.phone = 'বাংলাদেশের বৈধ মোবাইল নম্বর দিন (01XXXXXXXXX)।';
  if (!fields.district.trim()) errors.district = 'জেলা লিখুন।';
  if (!fields.thana.trim()) errors.thana = 'থানার নাম লিখুন।';
  if (!fields.village.trim()) errors.village = 'গ্রাম বা এলাকার নাম লিখুন।';
  if (!fields.road.trim()) errors.road = 'রোড বা বাসার বিস্তারিত ঠিকানা লিখুন।';
  return errors;
}
