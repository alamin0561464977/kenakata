import { ArrowLeft, Leaf, ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';

const policySections = [
  {
    title: 'আমরা কোন তথ্য সংগ্রহ করি',
    paragraphs: [
      'অ্যাকাউন্ট তৈরি বা সাইন ইন করার সময় আপনার নাম, ইমেইল ঠিকানা, প্রোফাইল ছবি এবং ব্যবহৃত সাইন-ইন পদ্ধতির পরিচয় Firebase Authentication-এর মাধ্যমে প্রক্রিয়া হতে পারে। Google বা Facebook ব্যবহার করলে সংশ্লিষ্ট প্রদানকারী তাদের অনুমোদিত প্রোফাইল তথ্য আমাদের সঙ্গে শেয়ার করতে পারে।',
      'আপনি অর্ডার করলে আপনার দেওয়া প্রাপকের নাম, ফোন নম্বর, ডেলিভারি ঠিকানা, অর্ডারের পণ্য ও লেনদেনের অবস্থা সংরক্ষণ করা হয়। আপনি চাইলে অ্যাকাউন্টে প্রোফাইল ছবি, ফোন নম্বর, পছন্দ, রিভিউ এবং সহায়তা-সংক্রান্ত তথ্যও যোগ করতে পারেন।',
      'কার্ট, পছন্দের পণ্য, তুলনার তালিকা এবং থিমের মতো কিছু পছন্দ আপনার ব্রাউজারে সংরক্ষিত থাকে। সেবা চালানো ও নিরাপত্তার জন্য অনুরোধ-সংক্রান্ত প্রযুক্তিগত তথ্যও প্রক্রিয়া হতে পারে।',
    ],
  },
  {
    title: 'তথ্য কীভাবে ব্যবহার করি',
    paragraphs: [
      'আপনার অ্যাকাউন্ট পরিচালনা, পরিচয় যাচাই, অর্ডার গ্রহণ ও ডেলিভারি, অর্ডারের অবস্থা জানানো, গ্রাহক সহায়তা এবং সেবার নিরাপত্তা নিশ্চিত করতে তথ্য ব্যবহার করা হয়।',
      'আপনার সম্মতিতে বা আপনার অনুরোধে পাঠানো যাচাইকরণ, পাসওয়ার্ড রিসেট এবং অর্ডার-সংক্রান্ত বার্তার জন্য যোগাযোগের তথ্য ব্যবহার হতে পারে। আপনার পছন্দ অনুযায়ী পণ্য দেখানো এবং সেবার সমস্যা শনাক্ত করতেও প্রাসঙ্গিক তথ্য ব্যবহৃত হতে পারে।',
    ],
  },
  {
    title: 'Firebase, Google ও Facebook',
    paragraphs: [
      'ইমেইল/পাসওয়ার্ড, Google এবং Facebook সাইন-ইন Firebase Authentication-এর মাধ্যমে পরিচালিত হয়। আপনার পরিচয় যাচাইয়ের জন্য Firebase একটি authentication ID token তৈরি করে; BazarMax-এর সার্ভার সেই token যাচাই করে আপনার BazarMax অ্যাকাউন্টের সঙ্গে যুক্ত করে।',
      'Google বা Facebook সাইন-ইন করলে সেই পরিষেবার গোপনীয়তা নীতি ও আপনার অনুমতির সেটিংস প্রযোজ্য। সংযুক্ত অ্যাপের অনুমতি Google বা Facebook অ্যাকাউন্ট থেকে প্রত্যাহার করতে পারেন। BazarMax-এ থাকা অ্যাকাউন্ট বা তথ্য মুছে ফেলার অনুরোধের জন্য নিচের “আপনার অধিকার ও তথ্য মুছে ফেলা” অংশ দেখুন।',
    ],
  },
  {
    title: 'কাদের সঙ্গে তথ্য শেয়ার হতে পারে',
    paragraphs: [
      'সেবা চালাতে প্রয়োজন অনুযায়ী Firebase Authentication, আমাদের API ও ডেটাবেস হোস্টিং, Cloudinary-তে প্রোফাইল ছবি সংরক্ষণ, ইমেইল/SMS যাচাইকরণ সরবরাহকারী এবং ডেলিভারি-সংশ্লিষ্ট সেবা প্রদানকারীর সঙ্গে সীমিত তথ্য শেয়ার হতে পারে। তারা নিজ নিজ সেবা দেওয়ার প্রয়োজন অনুযায়ী তথ্য প্রক্রিয়া করে।',
      'আমরা ব্যক্তিগত তথ্য বিক্রি করি না। আইন মেনে চলা, জালিয়াতি বা নিরাপত্তা-ঝুঁকি মোকাবিলা, অথবা BazarMax ও ব্যবহারকারীর অধিকার রক্ষার জন্য আইনসম্মত অনুরোধে তথ্য প্রকাশ করা হতে পারে।',
    ],
  },
  {
    title: 'সংরক্ষণ ও নিরাপত্তা',
    paragraphs: [
      'অ্যাকাউন্ট ও অর্ডারের তথ্য সেবা দেওয়া, বিরোধ সমাধান এবং প্রযোজ্য আইনি বা হিসাবরক্ষণ-সংক্রান্ত প্রয়োজন মেটানোর জন্য যতদিন দরকার ততদিন রাখা হতে পারে। ব্রাউজারে সংরক্ষিত পছন্দ আপনি ব্রাউজারের site data মুছে সরাতে পারেন।',
      'তথ্য সুরক্ষায় প্রবেশ-নিয়ন্ত্রণ, authentication এবং পরিবহনের সময় নিরাপদ সংযোগের মতো ব্যবস্থা নেওয়া হয়। কোনো অনলাইন ব্যবস্থা সম্পূর্ণ ঝুঁকিমুক্ত নয়; তাই আপনার পাসওয়ার্ড ও verification code গোপন রাখুন।',
    ],
  },
  {
    title: 'আপনার অধিকার ও তথ্য মুছে ফেলা',
    paragraphs: [
      'আপনার অ্যাকাউন্টের প্রোফাইল তথ্য ও ছবি Account settings থেকে পর্যালোচনা বা হালনাগাদ করতে পারেন। অ্যাকাউন্ট বন্ধ করা, আপনার তথ্যের অনুলিপি চাওয়া বা মুছে ফেলার অনুরোধ জানাতে hello@bazarmex.com ঠিকানায় যোগাযোগ করুন।',
      'অনুরোধ যাচাই করার পর প্রযোজ্য আইন ও চলমান অর্ডার/বিরোধ-সংক্রান্ত বাধ্যবাধকতা সাপেক্ষে ব্যবস্থা নেওয়া হবে। Google বা Facebook-এর সঙ্গে সরাসরি যুক্ত তথ্যের জন্য সংশ্লিষ্ট প্রদানকারীর privacy controls-ও ব্যবহার করুন।',
    ],
  },
  {
    title: 'শিশুদের গোপনীয়তা ও নীতির পরিবর্তন',
    paragraphs: [
      'BazarMax-এর কেনাকাটা ও অ্যাকাউন্ট সেবা শিশুদের লক্ষ্য করে তৈরি নয়। কোনো শিশুর তথ্য অভিভাবকের সম্মতি ছাড়া জমা হয়েছে বলে মনে হলে আমাদের সঙ্গে যোগাযোগ করুন।',
      'সেবা বা আইনি প্রয়োজন বদলালে এই নীতি হালনাগাদ হতে পারে। সর্বশেষ সংস্করণের তারিখ এই পাতায় দেখানো হবে।',
    ],
  },
];

export default function PrivacyPolicyPage() {
  useEffect(() => {
    document.title = 'গোপনীয়তা নীতি | BazarMax';
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = 'BazarMax কীভাবে অ্যাকাউন্ট, Google/Facebook sign-in, অর্ডার ও যোগাযোগের তথ্য সংগ্রহ, ব্যবহার ও সুরক্ষা করে—গোপনীয়তা নীতি।';
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}/privacy-policy`;
  }, []);

  return <main className="privacy-page">
    <header className="privacy-header">
      <a className="privacy-brand" href="/" aria-label="BazarMax হোম">
        <span><Leaf size={19} /></span>
        <b>BazarMax<small>THOUGHTFUL FINDS, MADE CLOSE</small></b>
      </a>
      <a className="privacy-back-link" href="/"><ArrowLeft size={15} /> দোকানে ফিরে যান</a>
    </header>
    <article className="privacy-content">
      <div className="privacy-eyebrow"><ShieldCheck size={16} /> আপনার তথ্য, আপনার অধিকার</div>
      <h1>গোপনীয়তা নীতি</h1>
      <p className="privacy-lead">BazarMax-এ আপনি কীভাবে কেনাকাটা করেন এবং আপনার তথ্য কীভাবে ব্যবহার হয়, এই নীতিতে তা সহজভাবে ব্যাখ্যা করা হয়েছে।</p>
      <p className="privacy-english-summary">BazarMax processes account, order and delivery information to provide the shopping service. Firebase Authentication supports email/password, Google and Facebook sign-in. We do not sell personal information. To request account or data deletion, contact hello@bazarmex.com.</p>
      <p className="privacy-updated">সর্বশেষ হালনাগাদ: ৪ ডিসেম্বর ২০২৬</p>
      {policySections.map((section, index) => <section className="privacy-section" key={section.title}>
        <h2><span>{String(index + 1).padStart(2, '0')}</span>{section.title}</h2>
        {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </section>)}
      <section className="privacy-contact">
        <h2>যোগাযোগ</h2>
        <p>এই নীতি, আপনার ব্যক্তিগত তথ্য বা তথ্য মুছে ফেলার অনুরোধ সম্পর্কে জানতে লিখুন:</p>
        <a href="mailto:hello@bazarmex.com">hello@bazarmex.com</a>
      </section>
      <p className="privacy-legal-note">Meta/Facebook App Review-এর Privacy Policy URL এবং Data Deletion Instructions URL হিসেবে প্রকাশিত সাইটের <code>/privacy-policy</code> ঠিকানাটি ব্যবহার করতে পারেন। উদাহরণ: <code>https://www.bazarmex.com/privacy-policy</code>।</p>
    </article>
    <footer className="privacy-footer">© {new Date().getFullYear()} BazarMax · <a href="/login">সাইন ইন</a></footer>
  </main>;
}
