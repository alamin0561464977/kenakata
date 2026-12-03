const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordComplexityPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d\s]).+$/;

export function validateLogin(values) {
  return {
    email: !values.email.trim()
      ? 'ইমেইল লিখুন।'
      : emailPattern.test(values.email.trim()) ? '' : 'সঠিক ইমেইল ঠিকানা লিখুন।',
    password: values.password ? '' : 'পাসওয়ার্ড লিখুন।',
  };
}

export function validateSignup(values) {
  return {
    name: values.name.trim() ? '' : 'আপনার পূর্ণ নাম লিখুন।',
    email: !values.email.trim()
      ? 'ইমেইল লিখুন।'
      : emailPattern.test(values.email.trim()) ? '' : 'সঠিক ইমেইল ঠিকানা লিখুন।',
    password: !values.password
      ? 'পাসওয়ার্ড লিখুন।'
      : values.password.length < 10
        ? 'পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।'
        : values.password.length > 128
          ? 'পাসওয়ার্ড সর্বোচ্চ ১২৮ অক্ষরের হতে পারে।'
          : passwordComplexityPattern.test(values.password)
            ? '' : 'বড় ও ছোট হাতের অক্ষর, সংখ্যা এবং বিশেষ চিহ্ন ব্যবহার করুন।',
    confirmPassword: !values.confirmPassword
      ? 'পাসওয়ার্ডটি আবার লিখুন।'
      : values.confirmPassword === values.password ? '' : 'দুটি পাসওয়ার্ড মিলছে না।',
  };
}

export function hasValidationErrors(errors) {
  return Object.values(errors).some(Boolean);
}
