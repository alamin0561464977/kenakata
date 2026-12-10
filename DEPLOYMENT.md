# প্রোডাকশন ডিপ্লয়মেন্ট

## ১. হোস্টিং সুপারিশ

এই application-এর জন্য সবচেয়ে সহজ এবং নির্ভরযোগ্য production setup হলো:

| অংশ | ফ্রি বিকল্প | পেইড/সুপারিশকৃত বিকল্প |
|---|---|---|
| Frontend | Netlify বা Cloudflare Pages | Cloudflare Pages বা Vercel |
| Backend | Render free web service | Render paid web service বা Railway |
| Database | MongoDB Atlas free tier | MongoDB Atlas M10 বা তার বেশি |
| Images | Cloudinary free tier | Cloudinary paid tier |
| Email | SendGrid free tier | SendGrid |
| Docker server | মাসে $5–$10 VPS | Managed VPS বা dedicated server |

Frontend ও Backend আলাদা রাখলে স্বতন্ত্রভাবে scale করা সহজ। MongoDB অবশ্যই replica set বা MongoDB Atlas-এ থাকতে হবে, কারণ stock reservation ও delivery reward-এর জন্য MongoDB transaction প্রয়োজন।

## ২. Production environment variables

কোনো real secret বা environment ফাইল source code বা Git repository-তে commit করবেন না।

Backend environment variables:

```env
NODE_ENV=production
PORT=5202
MONGODB_URI=mongodb+srv://USER:PASSWORD@HOST/kenakata-bd?retryWrites=true&w=majority
CLIENT_ORIGIN=https://www.bazarmex.com
PUBLIC_SITE_URL=https://www.bazarmex.com
JWT_SECRET=<৩২ বা তার বেশি characters-এর random string>
ADMIN_EMAIL=<Firebase-এ যাচাইকৃত একক administrator email>
FIREBASE_PROJECT_ID=<Firebase project ID>
FIREBASE_SERVICE_ACCOUNT_JSON=<service-account JSON অথবা ADC configure করুন>
CLOUDINARY_CLOUD_NAME=<cloudinary-cloud-name>
CLOUDINARY_API_KEY=<cloudinary-api-key>
CLOUDINARY_API_SECRET=<cloudinary-api-secret>
SENDGRID_API_KEY=<sendgrid-api-key-with-mail-send-permission>
EMAIL_FROM=<verified-sendgrid-sender-address>
```

The API sends mail through SendGrid's HTTPS endpoint, avoiding SMTP connection
timeouts. Verify the `EMAIL_FROM` address with SendGrid (Single Sender
Verification or Domain Authentication) and give the API key Mail Send access.
Set `PUBLIC_SITE_URL` to the public frontend origin; OTP emails load their
branding image from `<PUBLIC_SITE_URL>/logo.svg`.
The existing `SENDGRID_SMTP_PASS` key is accepted during migration, but
`SENDGRID_API_KEY` is the recommended name.

To replace the Bazar Max logo throughout the website, overwrite
`frontend/public/logo.svg` with your own SVG logo and redeploy. The same file is
used by the navigation, authentication pages, privacy page, and OTP emails.
Replace `frontend/public/favicon.svg` separately to change the browser favicon.
For email images to load, `PUBLIC_SITE_URL` must be publicly reachable over
HTTPS.

`ADMIN_EMAIL` সেট না থাকলেও API চালু হবে, তবে admin dashboard ও admin API
access বন্ধ থাকবে। Admin ব্যবহার করতে Render-এর environment settings-এ
একটি verified Firebase email হিসেবে `ADMIN_EMAIL` যোগ করুন।

Terminal থেকে random secret তৈরি করতে:

```bash
openssl rand -hex 32
```

Frontend ও Backend আলাদা deployment হলে frontend-এর environment:

```env
VITE_API_BASE_URL=https://api.bazarmex.com/api
```

Firebase Auth-এর জন্য Firebase Console-এর একই project ID `FIREBASE_PROJECT_ID`-তে
দিন। Backend host-এ Application Default Credentials configure করুন, অথবা secret
manager-এ service account JSON রেখে `FIREBASE_SERVICE_ACCOUNT_JSON` হিসেবে inject
করুন। Service account JSON-এ `project_id` থাকলে আলাদা project ID প্রয়োজন নেই।

একই domain-এর Docker deployment হলে:

```env
VITE_API_BASE_URL=/api
```

## ৩. Frontend ও Backend আলাদা deployment

### Render-এ Backend deploy

1. Repository-টি GitHub-এ push করুন।
2. Render dashboard থেকে **New > Web Service** নির্বাচন করুন।
3. Repository connect করুন।
4. **Root Directory** হিসেবে `backend` দিন।
5. Runtime হিসেবে `Node` নির্বাচন করুন।
6. Build command:

   ```bash
   npm ci && npm run build
   ```

7. Start command:

   ```bash
   npm run start:production
   ```

8. Node.js 20 সনাক্ত না হলে `NODE_VERSION=20` environment variable যোগ করুন।
9. উপরের backend environment variables Render dashboard-এ যোগ করুন।
10. Deploy করুন এবং health endpoint পরীক্ষা করুন:

   ```text
   https://YOUR-SERVICE.onrender.com/api/health
   ```

Health check path হিসেবে `/api/health` ব্যবহার করা যাবে।

### Cloudflare Pages-এ Frontend deploy

1. Cloudflare Pages dashboard থেকে repository-based project তৈরি করুন।
2. Framework preset হিসেবে **Vite** নির্বাচন করুন।
3. Root directory: `frontend`
4. Build command:

   ```bash
   npm run build:production
   ```

5. Output directory: `dist`
6. Environment variable হিসেবে:

   ```env
   VITE_API_BASE_URL=https://api.example.com/api
   ```

7. Deploy করার পর custom domain হিসেবে `example.com` যোগ করুন।
8. `www.example.com` alias হিসেবে যোগ করে apex domain-এ redirect করুন।

`/login` ও `/signup`-এর মতো client-side route সরাসরি খুললেও যেন `404` না আসে,
সে জন্য `frontend/public/_redirects` এবং `frontend/vercel.json`-এ SPA fallback
রয়েছে। Cloudflare Pages-এ কোনো custom 404 page যোগ করলে `/index.html`-এ fallback
নিশ্চিত করুন।

Netlify ব্যবহার করলে একই root directory, build command এবং `dist` output directory ব্যবহার করুন। Environment variables section-এ `VITE_API_BASE_URL` সেট করুন।

### Vercel-এ Frontend deploy

1. GitHub repository Vercel-এ import করুন।
2. Root directory: `frontend`
3. Build command: `npm run build:production`
4. Output directory: `dist`
5. Environment variable:

   ```env
   VITE_API_BASE_URL=https://api.example.com/api
   ```

6. Deploy করুন।
7. Vercel project settings থেকে `example.com` ও `www.example.com` domain যোগ করুন।

Firebase Console-এ Email/Password sign-in চালু রাখুন। নতুন password-based
account-এর জন্য backend SendGrid API দিয়ে ছয় সংখ্যার OTP পাঠায়; Firebase বা user
database-এ account তৈরি হয় OTP সফলভাবে যাচাই হওয়ার পরে। Firebase verification
link পাঠানো হয় না। Google sign-in আলাদা OAuth flow হিসেবে চালু থাকে।
`ADMIN_EMAIL`-এর Firebase account-এ email verification সম্পন্ন করতে হবে; সেই
ঠিকানার verified session থেকেই Admin Dashboard ও admin API ব্যবহার করা যাবে।

## ৪. VPS-এ Docker deployment

Frontend ও Backend একই origin থেকে সার্ভ করতে Ubuntu VPS ব্যবহার করা যাবে।

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2

git clone https://github.com/YOUR_USER/kenakata.git /opt/kenakata
cd /opt/kenakata

cp backend/.env.example backend/.env
nano backend/.env

docker compose up -d --build
```

VPS-এ TCP port 80 এবং 443 open রাখতে হবে। এই Docker setup Nginx দিয়ে `/api/*`, `/sitemap.xml` এবং `/robots.txt` Express backend-এ proxy করে।

## ৫. DNS ও custom domain mapping

নিচের নির্দেশনাগুলোতে `example.com`, `SERVER_IP` এবং hosting target value গুলো আপনার বাস্তব domain ও server মান দিয়ে replace করুন।

### আলাদা Frontend ও Backend hosting

| Service | Type | Name | Value |
|---|---|---|---|
| Frontend provider | CNAME বা provider-required record | `@` | Provider target |
| Frontend provider | CNAME বা provider-required record | `www` | Provider target |
| Render backend | CNAME | `api` | Render hostname, যেমন `YOUR-SERVICE.onrender.com` |

কিছু registrar apex domain-এর জন্য CNAME অনুমোদন করে না। সেক্ষেত্রে provider-এর দেওয়া `ALIAS`, `ANAME` বা A record ব্যবহার করুন।

প্রথমে hosting dashboard-এ domain/custom hostname যোগ করুন। তারপর DNS record যোগ করুন। Verification এবং SSL provisioning সম্পন্ন হতে অপেক্ষা করুন।

### VPS/Docker hosting

| Type | Name | Value | Notes |
|---|---|---|---|
| A | `@` | `SERVER_IP` | Apex domain |
| A | `www` | `SERVER_IP` | VPS-এর জন্য সবচেয়ে সহজ |

DNS update করার পর SSL certificate তৈরি করুন:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
sudo certbot renew --dry-run
```

Certbot domain ownership verify করে certificate দেয় এবং স্বয়ংক্রিয় renewal configure করে।

### Cloudflare ব্যবহার

1. Cloudflare account-এ domain যোগ করুন।
2. Domain registrar থেকে Cloudflare-এর nameservers সেট করুন।
3. Cloudflare DNS-এ প্রয়োজনীয় A/CNAME record যোগ করুন।
4. SSL/TLS mode হিসেবে **Full (strict)** নির্বাচন করুন।
5. **Always Use HTTPS** enable করুন।
6. `/api/*` request cache bypass বা cache exception হিসেবে সেট করুন।

Cloudflare Pages, Vercel বা Netlify ব্যবহার করলে শুধু DNS-এ server IP না দিয়ে provider dashboard-এর নির্ধারিত target বা record ব্যবহার করুন।

## ৬. SSL ও Production verification

নিচের প্রতিটি বিষয় পরীক্ষা করুন:

```bash
curl -Iv https://example.com
curl -f https://example.com/api/health
curl -f https://api.example.com/api/health
```

- Frontend HTTPS দিয়ে load হচ্ছে।
- API health endpoint `{ "status": "ok" }` ফিরিয়েছে।
- Backend-এর `CLIENT_ORIGIN` ঠিক `https://example.com`।
- MongoDB URI production database দেখাচ্ছে।
- MongoDB replica-set transaction কাজ করছে।
- Cloudinary credentials দিয়ে image upload কাজ করছে।
- SendGrid API key ও verified sender দিয়ে registration, order ও delivery email কাজ করছে।
- Frontend build-এ `http://` API URL নেই।
- Placeholder JWT, database, Cloudinary ও SendGrid values replace করা হয়েছে।
