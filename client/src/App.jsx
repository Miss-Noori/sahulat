import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from './services/api';
import socket from './services/socket';

/* ============================================================================
   SAHULAT — single-file, role-based frontend (paste into src/App.jsx)
   Needs: ./services/api (axios instance) and ./services/socket (socket.io client)

   Flow : login/signup popup -> Home -> Category (service + gender) -> provider profile
          -> schedule + payment (online / advance / cash on service) -> thank-you popup
          -> Dashboard (bookings & tracking, payments & history, complaints)
   NOTE : STATS / REVIEW_SUMMARY below are SAMPLE numbers. Replace with real data.
   ========================================================================== */

const TOKEN_KEY = 'sahulat_token';
const LOCAL_PROVIDERS_KEY = 'sahulat_local_providers';
const VIDEO_URL = '/hero.mp4'; // optional real video; built-in animated explainer plays if missing
const SEND_NOTES_TO_API = false;
const ADVANCE_PCT = 20;

const SERVICES = [
  { id: 'S001', name: 'AC Repair', category: 'Home Services', min: 2500, max: 6000, icon: '❄️' },
  { id: 'S002', name: 'Electrician', category: 'Home Services', min: 800, max: 3000, icon: '⚡' },
  { id: 'S003', name: 'Plumber', category: 'Home Services', min: 700, max: 2800, icon: '🔧' },
  { id: 'S004', name: 'Deep Cleaning', category: 'Home Services', min: 3000, max: 9000, icon: '✨' },
  { id: 'S005', name: 'Carpenter', category: 'Home Services', min: 1000, max: 4000, icon: '🪚' },
  { id: 'S006', name: 'Pest Control', category: 'Home Services', min: 2500, max: 7000, icon: '🛡️' },
  { id: 'S007', name: 'GP Consultation', category: 'Health', min: 1000, max: 2500, icon: '🩺' },
  { id: 'S008', name: 'Lab Test at Home', category: 'Health', min: 1500, max: 6000, icon: '🧪' },
  { id: 'S009', name: 'Physiotherapy Session', category: 'Health', min: 2000, max: 4500, icon: '💆' },
  { id: 'S010', name: 'Dental Check-up', category: 'Health', min: 1500, max: 4000, icon: '🦷' },
  { id: 'S011', name: 'Electricity Bill', category: 'Bills & Top-ups', min: 2000, max: 25000, icon: '💡' },
  { id: 'S012', name: 'Mobile Top-up', category: 'Bills & Top-ups', min: 100, max: 2000, icon: '📱' },
  { id: 'S013', name: 'Internet Bill', category: 'Bills & Top-ups', min: 2500, max: 6000, icon: '🌐' },
  { id: 'S014', name: 'Gas Bill', category: 'Bills & Top-ups', min: 500, max: 6000, icon: '🔥' },
  { id: 'S015', name: 'Home Tutor (Math)', category: 'Education', min: 3000, max: 12000, icon: '📐' },
  { id: 'S016', name: 'Quran Tutor', category: 'Education', min: 2500, max: 8000, icon: '📖' },
  { id: 'S017', name: 'Coding Class', category: 'Education', min: 4000, max: 15000, icon: '💻' },
];
const SERVICE_MAP = Object.fromEntries(SERVICES.map((s) => [s.id, s]));
const CATEGORIES = [
  { name: 'Home Services', icon: '🏠', blurb: 'AC, electrician, plumber, cleaning, carpentry and pest control', cls: 'c-home' },
  { name: 'Health', icon: '🩺', blurb: 'Doctors, lab tests, physiotherapy and dental care at home', cls: 'c-health' },
  { name: 'Bills & Top-ups', icon: '🧾', blurb: 'Electricity, gas, internet and mobile top-up help', cls: 'c-bills' },
  { name: 'Education', icon: '🎓', blurb: 'Math, Quran and coding tutors for every level', cls: 'c-edu' },
];
const CAT_CLASS = Object.fromEntries(CATEGORIES.map((c) => [c.name, c.cls]));

const AREAS = ['Gulshan-e-Iqbal', 'Gulistan-e-Johar', 'DHA', 'Clifton', 'PECHS', 'North Nazimabad', 'Nazimabad', 'Saddar', 'Lyari', 'Malir', 'Korangi', 'FB Area'];
const ONLINE_METHODS = ['Sahulat Wallet', 'JazzCash', 'Easypaisa', 'Raast', 'Card'];
const PAYMENT_METHODS = [...ONLINE_METHODS, 'Cash on Service'];
const PAY_MODES = [
  { id: 'full', title: 'Pay full amount online', sub: 'Fastest. Nothing to pay at the door.' },
  { id: 'advance', title: `Pay ${ADVANCE_PCT}% advance online`, sub: 'Confirms your slot. Pay the balance on service.' },
  { id: 'cod', title: 'Cash on service', sub: 'Pay the provider after the job is done.' },
];
const CHANNELS = ['App', 'Web', 'AI Assistant'];
const COMPLAINT_SUBJECTS = ['Overcharged', 'Provider No-Show', 'Reschedule Request', 'Service Quality'];
const TIME_SLOTS = [
  { label: 'Morning (9am to 12pm)', hour: 10 },
  { label: 'Afternoon (12pm to 5pm)', hour: 14 },
  { label: 'Evening (5pm to 9pm)', hour: 18 },
];
const STEPS = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed'];
const ALL_STATUSES = [...STEPS, 'Cancelled'];
const CSTEPS = ['Open', 'In Review', 'Resolved'];
const NEXT_STATUSES = {
  Requested: ['Accepted', 'In Progress', 'Completed', 'Cancelled'],
  Pending: ['Accepted', 'In Progress', 'Completed', 'Cancelled'],
  Accepted: ['On the way', 'In Progress', 'Completed', 'Cancelled'],
  'On the way': ['In Progress', 'Completed', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};
const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@sahulat.pk', password: 'Sahulat@123' },
  { label: 'Provider', email: 'provider@sahulat.pk', password: 'Sahulat@123' },
  { label: 'Admin', email: 'admin@sahulat.pk', password: 'Sahulat@123' },
];
const PREF_DEFAULTS = { area: AREAS[0], payment: 'Sahulat Wallet', slot: TIME_SLOTS[0].label, notes: '' };

// SAMPLE numbers for the marketing sections — replace with real figures
const STATS = [
  { n: '48,000+', l: 'Jobs completed', i: '✅' },
  { n: '4.8 / 5', l: 'Average rating', i: '⭐' },
  { n: '100%', l: 'ID-verified providers', i: '🛡️' },
  { n: '126K', l: 'Likes on provider profiles', i: '❤️' },
];
const TRUST = [
  { i: '🪪', t: 'ID & background checks', d: 'Every provider submits CNIC and references that our team verifies.', n: '100%', nl: 'providers verified' },
  { i: '🔒', t: 'Secure payments', d: 'Pay online with wallet, JazzCash, Easypaisa, Raast or card.', n: '0', nl: 'card details stored' },
  { i: '🎧', t: 'Support that answers', d: 'File a complaint and watch it move from Open to Resolved.', n: '24/7', nl: 'support desk' },
  { i: '📍', t: 'Live job tracking', d: 'Know when your provider accepts, travels and completes the job.', n: '5 steps', nl: 'tracked live' },
];
const REVIEW_SUMMARY = { count: '12,480', avg: 4.8, bars: [[5, 82], [4, 13], [3, 3], [2, 1], [1, 1]] };
const SEED_REVIEWS = [
  { id: 'r1', name: 'Sana R.', area: 'Gulshan-e-Iqbal', service: 'AC Repair', rating: 5, text: 'Technician arrived on time, explained the fault and fixed it in an hour. Advance payment made booking easy.', at: '2026-11-02' },
  { id: 'r2', name: 'Omar H.', area: 'DHA', service: 'Plumber', rating: 5, text: 'Chose a male plumber as I was away, and I could track the job from my phone. Very smooth.', at: '2026-10-21' },
  { id: 'r3', name: 'Nida A.', area: 'Clifton', service: 'Physiotherapy Session', rating: 5, text: 'I wanted a female physiotherapist and found one with great reviews instantly. Professional and kind.', at: '2026-10-09' },
  { id: 'r4', name: 'Bilal S.', area: 'PECHS', service: 'Electrician', rating: 4, text: 'Good work and fair price. Cash on service was convenient.', at: '2026-09-30' },
  { id: 'r5', name: 'Hira T.', area: 'North Nazimabad', service: 'Quran Tutor', rating: 5, text: 'My kids love their tutor. Booking and complaint tracking feel very transparent.', at: '2026-09-18' },
  { id: 'r6', name: 'Faisal M.', area: 'Malir', service: 'Deep Cleaning', rating: 5, text: 'Spotless house and a polite team. Will book again.', at: '2026-09-05' },
];

/* --------------------------- Seeded provider directory --------------------------- */
const MALE = ['Ahmed', 'Bilal', 'Fahad', 'Usman', 'Imran', 'Hamza', 'Zeeshan', 'Adeel'];
const FEMALE = ['Saba', 'Alina', 'Mahnoor', 'Anum', 'Hira', 'Sana', 'Ayesha', 'Zara'];
const SUR = ['Khan', 'Iqbal', 'Malik', 'Raza', 'Sheikh', 'Butt', 'Qureshi', 'Ansari'];
const SEED = SERVICES.flatMap((s, si) =>
  ['Male', 'Female'].flatMap((g, gi) =>
    Array.from({ length: 6 }, (_, i) => {
      const h = si * 7 + i * 3 + gi;
      return {
        provider_id: `L-${s.id}-${g[0]}${i + 1}`, service_id: s.id, gender: g,
        provider_name: `${(gi ? FEMALE : MALE)[(i + si) % 8]} ${SUR[(i * 3 + si) % 8]}`,
        exp: 2 + ((h * 5) % 11), rating: +(4 + (h % 10) / 10).toFixed(1), jobs: 20 + ((h * 17) % 180),
        area: AREAS[h % AREAS.length], verificationStatus: i % 5 === 4 ? 'pending' : 'verified', seed: true,
      };
    }),
  ),
);

/* -------------------------------- Helpers --------------------------------- */
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString()}`;
const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong. Please try again.';
const pad = (n) => String(n).padStart(2, '0');
const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return toDateInput(d); };
const slotHour = (label) => TIME_SLOTS.find((s) => s.label === label)?.hour ?? 10;
const fmtWhen = (iso) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
const fmtDay = (iso) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-PK', { dateStyle: 'medium' }) : ''; };
const initials = (u) => (u?.full_name || u?.provider_name || u?.name || u?.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const bookingCode = (b) => b.trackingNumber || b.booking_id || b._id;
const normStatus = (s) => (!s || s === 'Pending' ? 'Requested' : s);
const custName = (b) => b.customer_name || b.customer?.full_name || b.customer?.email || b.customer_id || '—';
const cid = (c) => c.id || c.complaint_id || c._id;
const hash = (s) => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0);
const genderOf = (p) => p.gender || (hash(p.provider_id) % 2 ? 'Female' : 'Male');
const hue = (s) => `hsl(${(hash(s) * 37) % 360},48%,40%)`;
const baseLikes = (id) => 40 + (hash(id) * 13) % 260;
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

/* --------------------------------- Styles --------------------------------- */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Inter:wght@400;500;600;700&display=swap');
.sh{--navy:#0a1f3d;--navy2:#12315c;--ink:#14243a;--ink2:#3b4d63;--muted:#6b7c90;--line:#e1e7ee;--paper:#f6f8fb;--teal:#0f766e;--teal-d:#0b5953;--teal-l:#e5f3f1;--gold:#c58a10;--gold-l:#fbf1d9;--rose:#c4324f;--rose-l:#fce9ed;--blue:#2457c5;--blue-l:#e8effc;--r:12px;
font-family:'Inter',system-ui,sans-serif;color:var(--ink);background:var(--paper);min-height:100vh;display:flex;flex-direction:column;line-height:1.55;-webkit-font-smoothing:antialiased}
.sh *{box-sizing:border-box}.sh h1,.sh h2,.sh h3,.sh h4{font-family:'Sora','Inter',sans-serif;margin:0;letter-spacing:-.02em;color:inherit}
.sh button{font-family:inherit;cursor:pointer}.sh button:disabled,.sh select:disabled{opacity:.55;cursor:not-allowed}
.sh :focus-visible{outline:3px solid rgba(15,118,110,.4);outline-offset:2px}
.wrap{width:100%;max-width:1160px;margin:0 auto;padding:0 22px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid transparent;border-radius:9px;padding:11px 18px;font-weight:600;font-size:14px;text-decoration:none;transition:.15s;white-space:nowrap}
.btn-primary{background:var(--teal);color:#fff}.btn-primary:hover:not(:disabled){background:var(--teal-d)}
.btn-gold{background:var(--gold);color:#fff}.btn-gold:hover:not(:disabled){background:#a97308}
.btn-ghost{background:#fff;color:var(--ink);border-color:var(--line)}.btn-ghost:hover:not(:disabled){border-color:var(--teal);color:var(--teal-d)}
.btn-light{background:#fff;color:var(--navy)}.btn-light:hover{background:#eef3fa}.btn-out{background:transparent;color:#fff;border-color:rgba(255,255,255,.55)}.btn-out:hover{background:rgba(255,255,255,.12)}
.btn-danger{background:var(--rose-l);color:var(--rose);border-color:#f3c4cf}.btn-sm{padding:7px 12px;font-size:12.5px;border-radius:8px}.btn-block{width:100%}.btn-lg{padding:14px 24px;font-size:15px}
/* header */
.nav{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:30}.nav-in{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 0;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:11px;background:none;border:0;padding:0;text-align:left;color:var(--navy)}.brand.dk{color:#fff}
.brand-t{font-family:'Sora',sans-serif;font-weight:800;font-size:21px;letter-spacing:-.01em;line-height:1}.brand-t b{color:var(--teal)}.brand.dk .brand-t b{color:#5fd0c4}
.brand-s{font-size:10.5px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);margin-top:4px;font-weight:600}.brand.dk .brand-s{color:#8fa6c4}
.nav-r{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.nav-l{display:flex;gap:2px}.nav-l button{background:none;border:0;color:var(--ink2);font-weight:600;font-size:14px;padding:8px 12px;border-radius:8px}.nav-l button:hover{background:var(--paper)}.nav-l button.on{color:var(--teal-d);background:var(--teal-l)}
.seg{display:inline-flex;background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:3px}.seg button{background:transparent;border:0;color:var(--ink2);padding:6px 10px;border-radius:7px;font-weight:600;font-size:12.5px}.seg button.on{background:var(--navy);color:#fff}
.me{display:flex;align-items:center;gap:9px}.avatar{width:34px;height:34px;border-radius:50%;background:var(--navy);display:grid;place-items:center;font-weight:700;font-size:13px;color:#fff;flex:none}
.me-n{font-size:13px;font-weight:600;line-height:1.15}.me-r{font-size:11px;color:var(--muted);text-transform:capitalize}
/* hero */
.hero{background:radial-gradient(900px 380px at 90% -10%,rgba(95,208,196,.22),transparent 60%),linear-gradient(135deg,var(--navy) 0%,var(--navy2) 100%);color:#fff}
.hero-g{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:44px;align-items:center;padding:64px 0 72px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);padding:6px 14px;border-radius:999px;font-size:12.5px;font-weight:600;margin-bottom:18px}
.hero h1{font-size:clamp(30px,4.2vw,50px);line-height:1.1;font-weight:800}.hero h1 em{font-style:normal;color:#5fd0c4}
.hero p.lead{color:#c3d1e6;font-size:16.5px;max-width:540px;margin:16px 0 24px}
.hero-btns{display:flex;gap:12px;flex-wrap:wrap}.qpick{display:flex;gap:8px;flex-wrap:wrap;margin-top:22px}.qpick button{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600}.qpick button:hover{background:rgba(255,255,255,.18)}
.snap{background:#fff;color:var(--ink);border-radius:18px;padding:22px;box-shadow:0 30px 70px rgba(0,0,0,.35)}.snap-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.snap-k{font-size:12px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.06em}
.snap h3{font-size:20px;margin:8px 0 2px}.snap-m{color:var(--muted);font-size:13px}.snap-row{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line);text-align:center}.snap-row b{display:block;font-family:'Sora',sans-serif;font-size:18px;color:var(--teal-d)}.snap-row span{font-size:11.5px;color:var(--muted)}
.statband{background:#fff;border-bottom:1px solid var(--line)}.statg{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;padding:22px 0}.stat{display:flex;gap:12px;align-items:center;padding:6px 10px}.stat .ic{font-size:26px}.stat b{display:block;font-family:'Sora',sans-serif;font-size:22px;color:var(--navy)}.stat span{font-size:12.5px;color:var(--muted)}
.pagehero{background:linear-gradient(135deg,var(--navy),var(--navy2));color:#fff;padding:30px 0}.pagehero h1{font-size:30px}.pagehero p{color:#c3d1e6;margin:6px 0 0}
.band{border-radius:20px;color:#fff;padding:42px;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:30px;align-items:center;margin:44px 0 0}
.band.b1{background:linear-gradient(120deg,#12315c,#0f766e)}.band.b2{background:linear-gradient(120deg,#5a1e3a,#c4324f)}
.band h2{font-size:clamp(24px,3vw,32px);font-weight:800}.band p{color:rgba(255,255,255,.85);margin:10px 0 20px;max-width:520px}.band .perks{display:grid;grid-template-columns:1fr 1fr;gap:10px}.band .perk{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:14px;font-size:13.5px}.band .perk b{display:block;font-size:20px;font-family:'Sora',sans-serif}
.section{padding:44px 0 4px}.sec-h{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:20px}.sec-h h2{font-size:28px;font-weight:800;color:var(--navy)}.sec-h p{margin:4px 0 0;color:var(--muted);font-size:14.5px}
.chips{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.chip{background:#fff;border:1px solid var(--line);color:var(--ink2);border-radius:999px;padding:7px 14px;font-weight:600;font-size:13px}.chip.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.gen{display:inline-flex;background:#fff;border:1px solid var(--line);border-radius:11px;padding:4px}.gen button{border:0;background:none;padding:9px 18px;border-radius:8px;font-weight:600;font-size:14px;color:var(--ink2)}.gen button.on{background:var(--teal);color:#fff}
.cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}.cat{background:#fff;border:1px solid var(--line);border-radius:16px;padding:22px;text-align:left;transition:.18s;display:flex;flex-direction:column;gap:10px}.cat:hover{border-color:var(--teal);box-shadow:0 14px 34px rgba(10,31,61,.1);transform:translateY(-3px)}
.cat h3{font-size:18px;color:var(--navy)}.cat p{margin:0;color:var(--muted);font-size:13.5px}.cat .go{margin-top:auto;font-weight:600;color:var(--teal-d);font-size:13.5px}
.tile{width:50px;height:50px;border-radius:13px;display:grid;place-items:center;font-size:25px}.c-home .tile,.tile.c-home{background:var(--teal-l)}.c-health .tile,.tile.c-health{background:var(--rose-l)}.c-bills .tile,.tile.c-bills{background:var(--gold-l)}.c-edu .tile,.tile.c-edu{background:var(--blue-l)}
.vid{border-radius:20px;overflow:hidden;background:var(--navy);aspect-ratio:16/7.5;position:relative;box-shadow:0 24px 60px rgba(10,31,61,.25)}.vid video{width:100%;height:100%;object-fit:cover;display:block}
.xp{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(700px 300px at 80% 0,rgba(95,208,196,.25),transparent 60%),linear-gradient(135deg,var(--navy),var(--navy2));color:#fff;padding:26px 30px}
.xp-top{display:flex;justify-content:space-between;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#8fa6c4;font-weight:600}.xp-mid{display:flex;align-items:center;gap:28px;flex:1}.xp-ic{font-size:76px;animation:pop .5s ease}.xp-mid h3{font-size:clamp(22px,3vw,32px);font-weight:700}.xp-mid p{color:#c3d1e6;margin:6px 0 0;max-width:420px}
@keyframes pop{from{transform:scale(.6);opacity:0}}.xp-bar{display:flex;align-items:center;gap:14px}.xp-bar button{width:38px;height:38px;border-radius:50%;border:0;background:#fff;color:var(--navy);font-size:15px;flex:none}
.xp-track{flex:1;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.xp-seg{height:5px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden;cursor:pointer;border:0;padding:0}.xp-seg i{display:block;height:100%;background:#5fd0c4}
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.tr{background:#fff;border:1px solid var(--line);border-radius:16px;padding:22px}.tr .ic{font-size:28px}.tr h4{font-size:16px;margin:10px 0 6px;color:var(--navy)}.tr p{margin:0;font-size:13.5px;color:var(--muted)}.tr .num{margin-top:14px;padding-top:12px;border-top:1px solid var(--line);font-family:'Sora',sans-serif;font-size:22px;font-weight:700;color:var(--teal-d)}.tr .num span{display:block;font-family:'Inter',sans-serif;font-size:12px;font-weight:500;color:var(--muted)}
.rv-g{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,2.2fr);gap:20px}.rv-sum{background:#fff;border:1px solid var(--line);border-radius:16px;padding:24px}.rv-big{font-family:'Sora',sans-serif;font-size:52px;font-weight:800;color:var(--navy);line-height:1}.rv-row{display:grid;grid-template-columns:22px 1fr 36px;gap:8px;align-items:center;font-size:12.5px;color:var(--muted);margin:7px 0}.rv-bar{height:7px;background:var(--paper);border-radius:9px;overflow:hidden}.rv-bar i{display:block;height:100%;background:var(--gold)}
.rv-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}.rv{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:10px}.rv p{margin:0;font-size:14px;color:var(--ink2)}.rv-by{display:flex;gap:10px;align-items:center;margin-top:auto}.rv-by .pav{width:36px;height:36px;font-size:13px}.star{color:var(--gold);font-weight:700;letter-spacing:1px}
.pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}.pc{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:11px;transition:.15s;position:relative}.pc:hover{border-color:var(--teal);box-shadow:0 12px 30px rgba(10,31,61,.09)}
.pc-h{display:flex;gap:12px;align-items:center;padding-right:44px}.pav{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700;font-size:17px;flex:none}.pc-n{font-weight:700;font-size:16px;color:var(--navy)}.pc-m{font-size:12.5px;color:var(--muted)}.pc-b{font-size:13.5px;color:var(--ink2);margin:0}.pc-f{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto}
.like{position:absolute;top:14px;right:14px;border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 9px;font-size:12px;font-weight:600;color:var(--muted)}.like.on{color:var(--rose);border-color:#f3c4cf;background:var(--rose-l)}
.badge{font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--blue-l);color:#1e4fb8;white-space:nowrap}.badge.paid,.badge.ok{background:#dff5e8;color:#14753c}.badge.unpaid,.badge.local{background:var(--gold-l);color:#8a5a00}.badge.cancel{background:var(--rose-l);color:var(--rose)}.badge.fem{background:#fde7f3;color:#a3236b}.badge.mal{background:var(--blue-l);color:#1e4fb8}
.empty{border:1.5px dashed var(--line);background:#fff;border-radius:var(--r);padding:28px;text-align:center;color:var(--muted);font-size:14px}
.panel{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px;margin-bottom:16px}.who{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:16px}.who h2{font-size:24px;color:var(--navy)}
.role-pill{display:inline-block;background:var(--teal-l);color:var(--teal-d);font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;text-transform:capitalize;margin-top:4px}
.tabs{display:flex;gap:4px;background:#e8edf3;padding:4px;border-radius:11px;flex-wrap:wrap}.tab{background:transparent;border:0;padding:8px 14px;border-radius:8px;font-weight:600;font-size:13.5px;color:var(--ink2)}.tab.on{background:#fff;color:var(--navy);box-shadow:0 1px 3px rgba(10,31,61,.12)}.tab em{font-style:normal;margin-left:6px;background:var(--paper);border-radius:999px;padding:1px 8px;font-size:12px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px}.kpi{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:16px}.kpi-l{font-size:12.5px;color:var(--muted);font-weight:600}.kpi-v{font-family:'Sora',sans-serif;font-size:24px;font-weight:700;color:var(--navy)}
.toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}.toolbar h3{font-size:19px;color:var(--navy)}.stack{display:flex;flex-direction:column;gap:12px}
.bk{border:1px solid var(--line);border-radius:12px;padding:16px;background:#fff}.bk-h{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start}
.bk-code{font-size:12px;font-weight:700;color:var(--teal-d);background:var(--teal-l);padding:3px 9px;border-radius:7px}.bk-t{display:flex;align-items:center;gap:10px;margin:8px 0 2px;font-weight:700;font-size:17px;color:var(--navy)}.bk-m{color:var(--muted);font-size:13px}.hint{font-size:12.5px;color:var(--muted)}
.badges{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.bk-act{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px;align-items:center}.bk-act .sp{flex:1}
.payline{margin-top:12px;background:var(--paper);border-radius:10px;padding:10px 12px;font-size:13px;display:flex;gap:16px;flex-wrap:wrap}.payline b{color:var(--navy)}
.stepper{list-style:none;margin:16px 0 4px;padding:0;display:grid}.stepper li{position:relative;text-align:center;font-size:11px;color:var(--muted);font-weight:600;padding-top:22px}
.stepper li::before{content:'';position:absolute;top:6px;left:-50%;width:100%;height:3px;background:var(--line)}.stepper li:first-child::before{display:none}
.stepper .dot{position:absolute;top:0;left:50%;transform:translateX(-50%);width:15px;height:15px;border-radius:50%;background:#fff;border:3px solid var(--line);z-index:1}
.stepper li.done::before,.stepper li.now::before{background:var(--teal)}.stepper li.done .dot{background:var(--teal);border-color:var(--teal)}.stepper li.now .dot{border-color:var(--teal);box-shadow:0 0 0 4px rgba(15,118,110,.2)}.stepper li.done,.stepper li.now{color:var(--ink)}
.hist{margin-top:12px;border-top:1px dashed var(--line);padding-top:10px;font-size:13px}.hist summary{cursor:pointer;font-weight:600;color:var(--muted);font-size:12.5px}
.tl{list-style:none;margin:0;padding:0}.tl li{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}.tl li:last-child{border:0}.tl .ti{width:36px;height:36px;border-radius:10px;background:var(--paper);display:grid;place-items:center;flex:none}.tl b{font-size:14px;color:var(--navy)}.tl small{display:block;color:var(--muted);font-size:12.5px}
.tbl-w{overflow-x:auto;border:1px solid var(--line);border-radius:12px}table.tbl{width:100%;border-collapse:collapse;font-size:13.5px;min-width:820px;background:#fff}.tbl th{text-align:left;font-size:12px;color:var(--muted);padding:11px 12px;border-bottom:1px solid var(--line);background:#f8fafc}.tbl td{padding:12px;border-bottom:1px solid #eef2f6}
.fld{display:flex;flex-direction:column;gap:6px}.fld>span{font-size:12.5px;font-weight:600;color:var(--ink2)}
.in{width:100%;border:1px solid #cbd6e2;border-radius:9px;padding:10px 12px;font:inherit;font-size:14px;background:#fff;color:var(--ink)}.in:focus{border-color:var(--teal);outline:0;box-shadow:0 0 0 3px rgba(15,118,110,.16)}
.fgrid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.fgrid .full{grid-column:1/-1}
.pm{display:flex;gap:12px;align-items:flex-start;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;text-align:left;width:100%}.pm.on{border-color:var(--teal);background:var(--teal-l)}.pm .rd{width:18px;height:18px;border-radius:50%;border:2px solid #a9b8c8;flex:none;margin-top:2px}.pm.on .rd{border:5px solid var(--teal)}.pm b{display:block;font-size:14px;color:var(--navy)}.pm span{font-size:12.5px;color:var(--muted)}
.sum{background:var(--paper);border-radius:12px;padding:12px 14px;font-size:13.5px;display:grid;gap:4px}.sum div{display:flex;justify-content:space-between}.sum .t{font-weight:700;color:var(--navy);border-top:1px solid var(--line);padding-top:6px;margin-top:2px}
.ov{position:fixed;inset:0;background:rgba(6,20,34,.62);backdrop-filter:blur(3px);z-index:50;display:grid;place-items:center;padding:16px}
.md{background:#fff;border-radius:18px;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-shadow:0 30px 80px rgba(0,0,0,.4)}.md-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:20px 22px 0}.md-h h3{font-size:21px;color:var(--navy)}.md-b{padding:16px 22px 22px;display:flex;flex-direction:column;gap:14px}
.x{background:var(--paper);border:0;width:32px;height:32px;border-radius:50%;font-size:18px;color:var(--ink2)}.prof{display:flex;gap:14px;align-items:center;background:var(--paper);border-radius:14px;padding:14px}
.thx{text-align:center;padding:10px 0}.thx .ok{width:72px;height:72px;border-radius:50%;background:#dff5e8;color:#14753c;display:grid;place-items:center;font-size:36px;margin:0 auto 12px}.thx h3{font-size:24px;color:var(--navy)}
.authtabs{display:flex;background:var(--paper);border-radius:11px;padding:4px;gap:4px}.authtabs button{flex:1;border:0;background:none;padding:9px 6px;border-radius:8px;font-weight:600;font-size:13px;color:var(--ink2)}.authtabs button.on{background:#fff;color:var(--navy);box-shadow:0 1px 3px rgba(10,31,61,.14)}
.toasts{position:fixed;right:16px;bottom:16px;z-index:80;display:flex;flex-direction:column;gap:10px;max-width:min(380px,calc(100vw - 32px))}.toast{background:var(--navy);color:#fff;border-radius:12px;padding:12px 14px;font-size:13.5px;font-weight:500;display:flex;gap:10px;border-left:4px solid #5fd0c4}.toast.error{border-left-color:#ff7a93}.toast.info{border-left-color:#f5c451}.toast button{margin-left:auto;background:none;border:0;color:#9fb6c8;font-size:16px}
.teaser{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:26px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
/* footer */
.foot{background:var(--navy);color:#a9bad1;margin-top:64px}.foot-top{display:grid;grid-template-columns:1.6fr 1fr 1fr 1.3fr;gap:36px;padding:52px 0 36px}.foot h5{font-family:'Sora',sans-serif;color:#fff;font-size:14px;margin:0 0 14px;letter-spacing:.02em}.foot p{font-size:13.5px;margin:14px 0 0;max-width:300px}
.foot a,.foot .fl{display:block;background:none;border:0;padding:0;margin:0 0 9px;color:#a9bad1;font-size:13.5px;text-align:left;text-decoration:none;cursor:pointer}.foot .fl:hover,.foot a:hover{color:#fff}
.soc{display:flex;gap:8px;margin-top:16px}.soc span{width:34px;height:34px;border-radius:9px;background:rgba(255,255,255,.08);display:grid;place-items:center;font-size:13px;font-weight:700;color:#fff}
.foot-mid{border-top:1px solid rgba(255,255,255,.12);padding:18px 0;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center}.pay-b{display:flex;gap:8px;flex-wrap:wrap}.pay-b span{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);padding:5px 11px;border-radius:7px;font-size:12px;color:#d6e0ee;font-weight:600}
.foot-bot{border-top:1px solid rgba(255,255,255,.12);padding:16px 0 22px;font-size:12.5px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:900px){.hero-g,.band,.rv-g{grid-template-columns:1fr}.hero-g{padding:44px 0 52px}.foot-top{grid-template-columns:1fr 1fr}.xp-ic{font-size:52px}}
@media(max-width:560px){.fgrid{grid-template-columns:1fr}.stepper li{font-size:10px}.me-n{display:none}.foot-top{grid-template-columns:1fr}.band{padding:26px}.band .perks{grid-template-columns:1fr}.nav-l{display:none}}
`;

/* ------------------------------ Small components -------------------------- */
function Logo({ dark }) {
  const id = dark ? 'lgd' : 'lgl';
  return (
    <div className={`brand ${dark ? 'dk' : ''}`}>
      <svg width="44" height="44" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="6" y1="3" x2="42" y2="45" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#12315C" /><stop offset="1" stopColor="#0F766E" />
          </linearGradient>
        </defs>
        <path d="M24 2.500L6 9.500v13.500c0 11.500 7.600 19.200 18 22.500 10.400-3.300 18-11 18-22.500V9.500L24 2.500z" fill={`url(#${id})`} />
        <path d="M13.500 24.500L24 15.500l10.500 9" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M16.500 23.500V33a1.500 1.500 0 001.500 1.500h12a1.500 1.500 0 001.500-1.500v-9.500" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20.500 28.500l2.800 2.800 5.200-5.800" stroke="#F2B63C" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div><div className="brand-t">Sahu<b>lat</b></div><div className="brand-s">Trusted services</div></div>
    </div>
  );
}

function Stepper({ status, steps = STEPS }) {
  const idx = steps.indexOf(steps === STEPS ? normStatus(status) : status);
  const cancelled = status === 'Cancelled';
  return (
    <ol className="stepper" style={{ gridTemplateColumns: `repeat(${steps.length},1fr)` }} aria-label={`Status: ${status}`}>
      {steps.map((s, i) => <li key={s} className={cancelled ? '' : i < idx ? 'done' : i === idx ? 'now' : ''}><span className="dot" />{s}</li>)}
    </ol>
  );
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md" role="dialog" aria-modal="true" aria-label={title}>
        <div className="md-h"><h3>{title}</h3><button type="button" className="x" onClick={onClose} aria-label="Close">×</button></div>
        <div className="md-b">{children}</div>
      </div>
    </div>
  );
}

const SCENES = [
  { i: '🔎', t: 'Pick a category', d: 'Home services, health, bills or education.' },
  { i: '👩‍🔧', t: 'Choose your provider', d: 'Filter male or female, read profiles, likes and reviews.' },
  { i: '📅', t: 'Schedule and pay your way', d: 'Pick a slot, then pay online, an advance, or cash on service.' },
  { i: '📍', t: 'Track every step', d: 'Live status from Requested to Completed, with full history.' },
];
/** Plays /hero.mp4 if present; otherwise an animated explainer with play/pause and scene timeline. */
function VideoPanel() {
  const [real, setReal] = useState(true);
  const [i, setI] = useState(0);
  const [p, setP] = useState(0);
  const [play, setPlay] = useState(true);
  useEffect(() => {
    if (real || !play) return undefined;
    const t = setInterval(() => setP((x) => { if (x >= 100) { setI((k) => (k + 1) % SCENES.length); return 0; } return x + 2; }), 100);
    return () => clearInterval(t);
  }, [real, play]);
  if (real) return <div className="vid"><video src={VIDEO_URL} controls muted loop playsInline preload="metadata" onError={() => setReal(false)} /></div>;
  const s = SCENES[i];
  return (
    <div className="vid">
      <div className="xp">
        <div className="xp-top"><span>How Sahulat works</span><span>Step {i + 1} of {SCENES.length}</span></div>
        <div className="xp-mid" key={i}><div className="xp-ic">{s.i}</div><div><h3>{s.t}</h3><p>{s.d}</p></div></div>
        <div className="xp-bar">
          <button type="button" onClick={() => setPlay((v) => !v)} aria-label={play ? 'Pause' : 'Play'}>{play ? '❚❚' : '▶'}</button>
          <div className="xp-track">{SCENES.map((x, k) => <button key={x.t} type="button" className="xp-seg" aria-label={x.t} onClick={() => { setI(k); setP(0); }}><i style={{ width: k < i ? '100%' : k === i ? `${p}%` : '0%' }} /></button>)}</div>
        </div>
      </div>
    </div>
  );
}

function ProviderCard({ p, onOpen, liked, onLike }) {
  const s = SERVICE_MAP[p.service_id];
  const g = genderOf(p);
  return (
    <article className="pc">
      <button type="button" className={`like ${liked ? 'on' : ''}`} onClick={() => onLike(p.provider_id)} aria-pressed={liked} aria-label={liked ? 'Unlike provider' : 'Like provider'}>{liked ? '♥' : '♡'} {baseLikes(p.provider_id) + (liked ? 1 : 0)}</button>
      <div className="pc-h">
        <div className="pav" style={{ background: hue(p.provider_id) }}>{initials(p)}</div>
        <div><div className="pc-n">{p.provider_name}</div><div className="pc-m">{s?.icon} {s?.name} · {p.area || 'Karachi'}</div></div>
      </div>
      <div className="badges">
        <span className={`badge ${g === 'Female' ? 'fem' : 'mal'}`}>{g}</span>
        <span className={`badge ${p.verificationStatus === 'verified' ? 'ok' : 'unpaid'}`}>{p.verificationStatus === 'verified' ? 'ID verified ✓' : 'Pending'}</span>
      </div>
      <p className="pc-b">{p.bio || `${p.exp ?? 3}+ years of experience in ${s?.name?.toLowerCase()}. Punctual, polite and well reviewed in ${p.area || 'Karachi'}.`}</p>
      <div className="pc-f">
        <span><span className="star">★ {p.rating ?? 4.5}</span> <span className="hint">({p.jobs ?? 0} jobs)</span></span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpen(p)}>View and schedule</button>
      </div>
    </article>
  );
}

function BookingCard({ b, view, pay, isBusy, onPay, onStatus, onComplaint, onReview, reviewed, nameOf }) {
  const status = b.status || 'Requested';
  const srv = SERVICE_MAP[b.service_id];
  const next = NEXT_STATUSES[status] ?? [];
  const hist = Array.isArray(b.statusHistory) ? b.statusHistory : [];
  const paying = isBusy(`pay-${b._id}`);
  const updating = isBusy(`status-${b._id}`);
  const label = (n) => (n === 'Accepted' ? 'Accept job' : n === 'Cancelled' ? 'Decline job' : `Mark ${n}`);
  return (
    <article className="bk">
      <div className="bk-h">
        <div>
          <span className="bk-code">{bookingCode(b)}</span>
          <div className="bk-t"><span className={`tile ${srv ? CAT_CLASS[srv.category] : ''}`} style={{ width: 38, height: 38, fontSize: 19 }}>{srv?.icon || '🧾'}</span>{srv?.name || b.service_id}</div>
          <div className="bk-m">{b.area} · {fmtWhen(b.scheduled_for)} · {view === 'provider' ? `Customer ${custName(b)}` : `Provider ${nameOf(b.provider_id)}`} · <strong style={{ color: '#14243a' }}>{pkr(b.quoted_price_pkr)}</strong></div>
        </div>
        <div className="badges">
          <span className={`badge ${status === 'Cancelled' ? 'cancel' : ''}`}>{status}</span>
          <span className={`badge ${pay && pay.due <= 0 ? 'paid' : 'unpaid'}`}>{pay && pay.due <= 0 ? 'Paid' : pay?.paid > 0 ? 'Advance paid' : pay?.mode === 'cod' ? 'Cash on service' : 'Unpaid'}</span>
        </div>
      </div>
      {status === 'Cancelled' ? <p className="hint" style={{ marginTop: 14, color: '#c4324f', fontWeight: 600 }}>This booking was cancelled.</p> : <Stepper status={status} />}
      {view === 'customer' && pay && (
        <div className="payline"><span>Total <b>{pkr(pay.total)}</b></span><span>Paid <b>{pkr(pay.paid)}</b></span><span>Balance <b>{pkr(pay.due)}</b>{pay.due > 0 && pay.mode === 'cod' ? ' (cash on service)' : ''}</span></div>
      )}
      <div className="bk-act">
        {view === 'customer' && (
          <>
            {pay?.due > 0 && status !== 'Cancelled' && <button type="button" className="btn btn-gold btn-sm" disabled={paying} onClick={() => onPay(b, pay.due)}>{paying ? 'Processing…' : `Pay ${pkr(pay.due)} online`}</button>}
            {next.includes('Cancelled') && <button type="button" className="btn btn-danger btn-sm" disabled={updating} onClick={() => onStatus(b._id, 'Cancelled')}>Cancel booking</button>}
            {status === 'Completed' && !reviewed && <button type="button" className="btn btn-primary btn-sm" onClick={() => onReview(b)}>Rate this service</button>}
            <span className="sp" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onComplaint(bookingCode(b))}>Report an issue</button>
          </>
        )}
        {view === 'provider' && (
          <>
            {!next.length && <span className="hint">No further actions for this job.</span>}
            {next.map((n) => <button key={n} type="button" disabled={updating} onClick={() => onStatus(b._id, n)} className={`btn btn-sm ${n === 'Accepted' ? 'btn-primary' : n === 'Cancelled' ? 'btn-danger' : 'btn-ghost'}`}>{label(n)}</button>)}
          </>
        )}
      </div>
      <details className="hist">
        <summary>Status history ({hist.length || 1})</summary>
        {hist.length ? hist.map((h, i) => <div key={`${h.status}-${i}`}><strong>{h.status}</strong> — {h.note || 'Updated'}</div>) : <div><strong>{status}</strong></div>}
      </details>
    </article>
  );
}

/* ---------------------------------- App ----------------------------------- */
export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));
  const [bookings, setBookings] = useState([]);
  const [apiProviders, setApiProviders] = useState([]);
  const [localProviders, setLocalProviders] = useState(() => store.get(LOCAL_PROVIDERS_KEY, []));
  const [notifications, setNotifications] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [reviews, setReviews] = useState(() => store.get('sahulat_reviews', []));
  const [likes, setLikes] = useState(() => store.get('sahulat_likes', []));
  const [loading, setLoading] = useState(false);

  const [view, setView] = useState('home');
  const [cat, setCat] = useState(null);
  const [svc, setSvc] = useState('all');
  const [gender, setGender] = useState('Any');
  const [sort, setSort] = useState('rating');
  const [tab, setTab] = useState('bookings');
  const [statusFilter, setStatusFilter] = useState('All');
  const [trackQ, setTrackQ] = useState('');
  const [adminQuery, setAdminQuery] = useState('');
  const [prefs, setPrefs] = useState(PREF_DEFAULTS);
  const [modal, setModal] = useState(null); // auth | provider | thanks | review
  const [authTab, setAuthTab] = useState('login');
  const [chosen, setChosen] = useState(null);
  const [pending, setPending] = useState(null);
  const [thanks, setThanks] = useState(null);
  const [rv, setRv] = useState({ b: null, rating: 5, text: '' });
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(() => new Set());

  const [creds, setCreds] = useState({ email: DEMO_ACCOUNTS[0].email, password: DEMO_ACCOUNTS[0].password });
  const [su, setSu] = useState({ full_name: '', email: '', password: '', service_id: 'S001', gender: 'Male', exp: 3, area: AREAS[0], bio: '' });
  const [slot, setSlot] = useState({ date: tomorrow(), time: TIME_SLOTS[0].label, area: AREAS[0], channel: 'App' });
  const [payPick, setPayPick] = useState({ mode: 'advance', method: 'JazzCash' });
  const [cDraft, setCDraft] = useState({ bookingId: '', subject: COMPLAINT_SUBJECTS[0], message: '' });

  const rooms = useRef(new Set());
  const topRef = useRef(null);
  const welcomed = useRef(false);
  const role = user ? (['admin', 'provider'].includes(user.role) ? user.role : 'customer') : 'guest';
  const isCustomer = role === 'customer';

  const toast = useCallback((type, text) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, type, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6500);
  }, []);
  const isBusy = useCallback((k) => busy.has(k), [busy]);
  const run = useCallback(async (key, fn) => {
    let dup = false;
    setBusy((p) => { dup = p.has(key); return dup ? p : new Set(p).add(key); });
    if (dup) return undefined;
    try { return await fn(); } catch (e) { toast('error', errMsg(e)); return undefined; }
    finally { setBusy((p) => { const n = new Set(p); n.delete(key); return n; }); }
  }, [toast]);
  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const openAuth = (t = 'login') => { setAuthTab(t); setModal('auth'); };

  /* ---- data ---- */
  const loadDashboard = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    try {
      const [b, n, p, c] = await Promise.all([api.get('/bookings'), api.get('/notifications'), api.get('/providers'), api.get('/complaints').catch(() => null)]);
      setBookings(b.data.bookings || []);
      setNotifications(n.data.notifications || []);
      setApiProviders(p.data.providers || []);
      if (c?.data?.complaints) setComplaints((prev) => [...prev.filter((x) => x.local), ...c.data.complaints]);
    } catch (e) { toast('error', `Couldn't load your data: ${errMsg(e)}`); }
  }, [toast]);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return undefined;
    let off = false;
    api.get('/auth/me').then((r) => !off && setUser(r.data.user || r.data)).catch(() => localStorage.removeItem(TOKEN_KEY)).finally(() => !off && setChecking(false));
    return () => { off = true; };
  }, []);

  // Welcome popup: sign in / join as soon as the site opens
  useEffect(() => {
    if (!checking && !user && !welcomed.current) { welcomed.current = true; openAuth('login'); }
  }, [checking, user]);

  useEffect(() => {
    if (!user) { setBookings([]); setNotifications([]); setComplaints([]); setLedger([]); rooms.current.clear(); return; }
    setLoading(true);
    loadDashboard().finally(() => setLoading(false));
    setLedger(store.get(`sahulat_pay:${user.email}`, []));
  }, [user, loadDashboard]);

  useEffect(() => {
    if (!user) { setPrefs(PREF_DEFAULTS); return; }
    setTab(role === 'provider' ? 'jobs' : 'bookings');
    setStatusFilter('All');
    if (role === 'customer') {
      const p = { ...PREF_DEFAULTS, ...store.get(`sahulat_prefs:${user.email}`, {}) };
      setPrefs(p); setSlot((s) => ({ ...s, area: p.area, time: p.slot }));
      setPayPick((x) => ({ ...x, method: ONLINE_METHODS.includes(p.payment) ? p.payment : x.method }));
    }
  }, [user?.email, role]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) return undefined;
    const onNotif = (n) => { setNotifications((p) => [n, ...p]); toast('info', `${n.title}: ${n.message}`); loadDashboard(); };
    const rejoin = () => rooms.current.forEach((r) => socket.emit('join:booking', r));
    socket.on('sahulat:notification', onNotif); socket.on('connect', rejoin);
    return () => { socket.off('sahulat:notification', onNotif); socket.off('connect', rejoin); };
  }, [user, loadDashboard, toast]);

  useEffect(() => {
    bookings.forEach((b) => { if (b.trackingNumber && !rooms.current.has(b.trackingNumber)) { rooms.current.add(b.trackingNumber); socket.emit('join:booking', b.trackingNumber); } });
    if (bookings.length) setCDraft((c) => (c.bookingId ? c : { ...c, bookingId: bookingCode(bookings[0]) }));
  }, [bookings]);

  /* ---- derived ---- */
  const providers = useMemo(() => {
    const seen = new Set();
    return [...apiProviders, ...localProviders, ...SEED].filter((p) => (seen.has(p.provider_id) ? false : seen.add(p.provider_id)));
  }, [apiProviders, localProviders]);
  const nameOf = useCallback((id) => providers.find((p) => p.provider_id === id)?.provider_name || id, [providers]);

  const catServices = useMemo(() => SERVICES.filter((s) => s.category === cat), [cat]);
  const shown = useMemo(() => {
    const ids = svc === 'all' ? catServices.map((s) => s.id) : [svc];
    const list = providers.filter((p) => ids.includes(p.service_id) && (gender === 'Any' || genderOf(p) === gender));
    return [...list].sort((a, b) => (sort === 'exp' ? (b.exp ?? 0) - (a.exp ?? 0) : sort === 'jobs' ? (b.jobs ?? 0) - (a.jobs ?? 0) : (b.rating ?? 0) - (a.rating ?? 0)));
  }, [providers, catServices, svc, gender, sort]);

  const payInfo = useCallback((b) => {
    const entries = ledger.filter((e) => e.bookingId === b._id);
    const total = Number(b.quoted_price_pkr || 0);
    const paid = Math.min(total, entries.filter((e) => e.status === 'Paid').reduce((t, e) => t + e.amount, 0)) || (b.isPaid ? total : 0);
    const mode = entries.some((e) => e.kind === 'cod') ? 'cod' : entries[entries.length - 1]?.kind || 'full';
    return { total, paid, due: Math.max(0, total - paid), mode };
  }, [ledger]);

  const allReviews = useMemo(() => [...reviews, ...SEED_REVIEWS], [reviews]);
  const reviewedIds = useMemo(() => new Set(reviews.map((r) => r.bookingId)), [reviews]);
  const active = bookings.filter((b) => !['Completed', 'Cancelled'].includes(b.status));
  const available = bookings.filter((b) => normStatus(b.status) === 'Requested');
  const mine = bookings.filter((b) => normStatus(b.status) !== 'Requested');
  const openComplaints = complaints.filter((c) => c.status !== 'Resolved').length;
  const paidTotal = ledger.filter((e) => e.status === 'Paid').reduce((t, e) => t + e.amount, 0);
  const dueTotal = bookings.filter((b) => b.status !== 'Cancelled').reduce((t, b) => t + payInfo(b).due, 0);

  const customerRows = useMemo(() => {
    const q = trackQ.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter === 'Active' && ['Completed', 'Cancelled'].includes(b.status)) return false;
      if ((statusFilter === 'Completed' || statusFilter === 'Cancelled') && b.status !== statusFilter) return false;
      return !q || `${bookingCode(b)} ${SERVICE_MAP[b.service_id]?.name} ${b.area} ${nameOf(b.provider_id)}`.toLowerCase().includes(q);
    });
  }, [bookings, statusFilter, trackQ, nameOf]);
  const adminRows = useMemo(() => {
    const q = adminQuery.trim().toLowerCase();
    return bookings.filter((b) => (statusFilter === 'All' || normStatus(b.status) === statusFilter) && (!q || `${bookingCode(b)} ${SERVICE_MAP[b.service_id]?.name} ${b.area} ${custName(b)} ${b.provider_id}`.toLowerCase().includes(q)));
  }, [bookings, adminQuery, statusFilter]);

  // Customer activity timeline: bookings, status changes, payments, complaints, reviews
  const activity = useMemo(() => {
    const code = (id) => { const b = bookings.find((x) => x._id === id); return b ? bookingCode(b) : id; };
    const ev = [
      ...bookings.map((b) => ({ at: b.createdAt || b.scheduled_for, i: '📅', t: `Booked ${SERVICE_MAP[b.service_id]?.name || b.service_id} (${bookingCode(b)})`, s: `With ${nameOf(b.provider_id)} · ${b.area} · scheduled ${fmtWhen(b.scheduled_for)}` })),
      ...bookings.flatMap((b) => (b.statusHistory || []).filter((h) => h.status !== 'Requested').map((h) => ({ at: h.at || h.date || h.timestamp || b.createdAt, i: '🔄', t: `${bookingCode(b)} is ${h.status}`, s: h.note || '' }))),
      ...ledger.map((e) => ({ at: e.at, i: '💳', t: `${e.label}: ${pkr(e.amount)} via ${e.method}`, s: `Booking ${code(e.bookingId)} · ${e.status}` })),
      ...complaints.map((c) => ({ at: c.createdAt || c.date, i: '📣', t: `Complaint ${cid(c)}: ${c.subject}`, s: `Status: ${c.status}` })),
      ...reviews.map((r) => ({ at: r.at, i: '⭐', t: `You rated ${r.service} ${r.rating}/5`, s: r.text })),
    ];
    return ev.sort((a, b) => (new Date(b.at).getTime() || 0) - (new Date(a.at).getTime() || 0));
  }, [bookings, ledger, complaints, reviews, nameOf]);

  const kpiItems = {
    customer: [['My bookings', bookings.length], ['In progress', active.length], ['Paid so far', pkr(paidTotal)], ['Balance due', pkr(dueTotal)]],
    provider: [['Available jobs', available.length], ['My active jobs', mine.filter((b) => !['Completed', 'Cancelled'].includes(b.status)).length], ['Completed', bookings.filter((b) => b.status === 'Completed').length], ['Earned (paid)', pkr(bookings.filter((b) => b.status === 'Completed' && b.isPaid).reduce((t, b) => t + Number(b.quoted_price_pkr || 0), 0))]],
    admin: [['Bookings', bookings.length], ['Paid', bookings.filter((b) => b.isPaid).length], ['Providers', providers.length], ['Open complaints', openComplaints]],
  }[role] || [];

  const tabs = !user ? [] : {
    customer: [['bookings', 'Bookings & tracking', bookings.length], ['history', 'Payments & history', ledger.length], ['complaints', 'Complaints', complaints.length], ['prefs', 'Preferences'], ['alerts', 'Alerts', notifications.length]],
    provider: [['jobs', 'Available jobs', available.length], ['mine', 'My jobs', mine.length], ['alerts', 'Alerts', notifications.length]],
    admin: [['bookings', 'All bookings', bookings.length], ['complaints', 'Complaints', complaints.length], ['providers', 'Providers', providers.length], ['alerts', 'Alerts', notifications.length]],
  }[role];

  const selSrv = chosen && SERVICE_MAP[chosen.service_id];
  const estTotal = selSrv?.min || 0;
  const estAdvance = Math.round((estTotal * ADVANCE_PCT) / 100);

  /* ---- actions ---- */
  const openCategory = (name) => { setCat(name); setSvc('all'); setGender('Any'); setView('category'); scrollTop(); };
  const goDash = () => { setView('dash'); scrollTop(); };
  const goHome = (id) => { setView('home'); setTimeout(() => (id ? document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) : scrollTop()), 50); };
  const updatePrefs = (patch) => setPrefs((p) => { const n = { ...p, ...patch }; if (user) store.set(`sahulat_prefs:${user.email}`, n); return n; });
  const toggleLike = (id) => setLikes((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; store.set('sahulat_likes', n); return n; });
  const recordPay = (entry) => setLedger((l) => { const n = [entry, ...l]; if (user) store.set(`sahulat_pay:${user.email}`, n); return n; });

  const openProvider = (p) => {
    if (!user) { setPending(p); openAuth('login'); toast('info', 'Sign in or join as a customer to schedule this provider.'); return; }
    if (!isCustomer) { toast('info', 'Only customer accounts can create bookings.'); return; }
    setChosen(p); setModal('provider');
  };

  const signIn = (email, password) => run('login', async () => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, res.data.token);
    const u = res.data.user;
    setUser(u);
    toast('success', `Signed in as ${u.full_name || u.email} (${u.role})`);
    if (pending && !['admin', 'provider'].includes(u.role)) { setChosen(pending); setModal('provider'); } else { setModal(null); if (u.role !== 'customer') setView('dash'); }
    setPending(null);
  });
  const signOut = () => { localStorage.removeItem(TOKEN_KEY); setUser(null); setModal(null); setView('home'); toast('info', 'Signed out.'); };

  const register = () => run('signup', async () => {
    const asProvider = authTab === 'provider';
    const { full_name, email, password } = su;
    if (!full_name.trim() || !email.trim() || password.length < 6) return toast('error', 'Enter your name, email and a password of 6+ characters.');
    let apiOk = true;
    try { await api.post('/auth/register', { full_name: full_name.trim(), email: email.trim(), password, role: asProvider ? 'provider' : 'customer' }); }
    catch (e) { if (e.response && e.response.status !== 404) throw e; apiOk = false; }
    if (asProvider) {
      const profile = { provider_id: `L-${Date.now().toString(36).toUpperCase()}`, service_id: su.service_id, provider_name: full_name.trim(), gender: su.gender, exp: Number(su.exp) || 0, area: su.area, bio: su.bio.trim(), rating: 5, jobs: 0, verificationStatus: 'pending', added: true };
      api.post('/providers', { ...profile, email: email.trim() }).catch(() => {});
      const next = [profile, ...localProviders];
      setLocalProviders(next); store.set(LOCAL_PROVIDERS_KEY, next);
      toast('success', 'Your provider profile is now listed in its category.');
    }
    if (apiOk) await signIn(email.trim(), password);
    else { toast('info', 'Account API (/auth/register) not found, so sign-in is not available yet.'); setModal(null); }
  });

  const payOnline = async (b, amount, kind, method) => {
    await api.post('/payments', { bookingId: b._id, method, amount, kind }, { headers: { 'Idempotency-Key': `pay-${b._id}-${kind}-${amount}` } });
    recordPay({ bookingId: b._id, kind, label: kind === 'advance' ? 'Advance paid' : kind === 'balance' ? 'Balance paid' : 'Full payment', amount, method, status: 'Paid', at: new Date().toISOString() });
  };

  const createBooking = () => run('create', async () => {
    const when = new Date(`${slot.date}T${pad(slotHour(slot.time))}:00`);
    if (when < new Date()) return toast('error', 'Choose a time in the future.');
    const payload = { service_id: chosen.service_id, provider_id: chosen.provider_id, area: slot.area, channel: slot.channel, scheduled_for: when.toISOString() };
    if (SEND_NOTES_TO_API && prefs.notes.trim()) payload.notes = prefs.notes.trim();
    const bk = (await api.post('/bookings', payload)).data.booking;
    const total = Number(bk.quoted_price_pkr || estTotal);
    const { mode, method } = payPick;
    let paid = 0;
    if (mode === 'cod') {
      recordPay({ bookingId: bk._id, kind: 'cod', label: 'Cash on service', amount: total, method: 'Cash on Service', status: 'Due on service', at: new Date().toISOString() });
    } else {
      const amount = mode === 'advance' ? Math.round((total * ADVANCE_PCT) / 100) : total;
      try { await payOnline(bk, amount, mode, method); paid = amount; }
      catch (e) { toast('error', `Booking created, but online payment failed: ${errMsg(e)}. You can pay from your dashboard.`); }
    }
    setThanks({ code: bookingCode(bk), provider: chosen.provider_name, service: selSrv?.name, when: when.toISOString(), area: slot.area, total, paid, due: Math.max(0, total - paid), mode, method: mode === 'cod' ? 'Cash on Service' : method });
    setModal('thanks'); setChosen(null);
    await loadDashboard();
  });

  const payBalance = (b, amount) => run(`pay-${b._id}`, async () => {
    const method = ONLINE_METHODS.includes(prefs.payment) ? prefs.payment : 'Sahulat Wallet';
    await payOnline(b, amount, 'balance', method);
    toast('success', `Paid ${pkr(amount)} via ${method}.`);
    await loadDashboard();
  });
  const setStatus = (id, status) => run(`status-${id}`, async () => {
    const res = await api.patch(`/bookings/${id}/status`, { status, note: `Status changed to ${status}` });
    toast('success', `${res.data.booking.trackingNumber} is now ${res.data.booking.status}.`);
    await loadDashboard();
  });
  const verifyProvider = (p) => run(`verify-${p._id}`, async () => {
    await api.patch(`/providers/${p._id}/verify`, { verificationStatus: 'verified' });
    toast('success', `Provider ${p.provider_id} verified.`); await loadDashboard();
  });
  const reportIssue = (code) => { setCDraft((c) => ({ ...c, bookingId: code || c.bookingId })); setView('dash'); setTab('complaints'); scrollTop(); };
  const startReview = (b) => { setRv({ b, rating: 5, text: '' }); setModal('review'); };
  const submitReview = () => {
    if (!rv.text.trim()) return toast('error', 'Please write a short review.');
    const r = { id: `u${Date.now()}`, bookingId: rv.b._id, name: user.full_name || 'Customer', area: rv.b.area, service: SERVICE_MAP[rv.b.service_id]?.name || rv.b.service_id, rating: rv.rating, text: rv.text.trim(), at: new Date().toISOString() };
    const n = [r, ...reviews]; setReviews(n); store.set('sahulat_reviews', n); setModal(null); toast('success', 'Thanks for your review!');
  };

  const submitComplaint = (e) => {
    e.preventDefault();
    return run('complaint', async () => {
      const message = cDraft.message.trim();
      if (!message) return toast('error', 'Please describe the issue before submitting.');
      let item; let local = false;
      try { item = (await api.post('/complaints', { bookingId: cDraft.bookingId, subject: cDraft.subject, message })).data.complaint; }
      catch (err) {
        if (err.response && err.response.status !== 404) throw err;
        local = true;
        item = { id: `CMP-${Date.now().toString().slice(-4)}`, bookingId: cDraft.bookingId || 'N/A', subject: cDraft.subject, message, status: 'Open', date: new Date().toISOString().slice(0, 10), createdAt: new Date().toISOString(), local: true };
      }
      setComplaints((p) => [item, ...p]); setCDraft((c) => ({ ...c, message: '' }));
      toast('success', `Complaint ${cid(item)} logged${local ? ' (saved locally, /complaints API not found)' : ''}.`);
      return undefined;
    });
  };
  const advanceComplaint = (c) => run(`cmp-${cid(c)}`, async () => {
    const nextS = CSTEPS[Math.min(CSTEPS.length - 1, CSTEPS.indexOf(c.status) + 1)] || 'In Review';
    if (!c.local) { try { await api.patch(`/complaints/${c._id || c.id}`, { status: nextS }); } catch (err) { if (err.response && err.response.status !== 404) throw err; } }
    setComplaints((all) => all.map((x) => (cid(x) === cid(c) ? { ...x, status: nextS } : x)));
    toast('success', `Complaint ${cid(c)} moved to ${nextS}.`);
  });

  /* ---- reusable blocks ---- */
  const statusChips = (list) => <div className="chips">{list.map((f) => <button key={f} type="button" className={`chip ${statusFilter === f ? 'on' : ''}`} onClick={() => setStatusFilter(f)}>{f}</button>)}</div>;
  const listOrEmpty = (items, render, text) => (items.length ? items.map(render) : <div className="empty">{text}</div>);
  const complaintCard = (c, admin) => (
    <div key={cid(c)} className="bk">
      <div className="bk-h">
        <div><span className="bk-code">{cid(c)}</span><div className="bk-t" style={{ fontSize: 15 }}>{c.subject}</div><div className="bk-m">Booking {c.bookingId}{c.date ? ` · ${c.date}` : ''}</div></div>
        <div className="badges">{c.local && <span className="badge local">Local only</span>}<span className={`badge ${c.status === 'Resolved' ? 'ok' : ''}`}>{c.status}</span>
          {admin && c.status !== 'Resolved' && <button type="button" className="btn btn-primary btn-sm" disabled={isBusy(`cmp-${cid(c)}`)} onClick={() => advanceComplaint(c)}>{c.status === 'Open' ? 'Start review' : 'Mark resolved'}</button>}</div>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 14 }}>{c.message}</p>
      <Stepper status={c.status} steps={CSTEPS} />
    </div>
  );
  const latest = bookings[0];

  /* ---- render ---- */
  return (
    <div className="sh">
      <style>{CSS}</style>

      <header className="nav">
        <div className="wrap nav-in">
          <button type="button" className="brand" onClick={() => goHome()} aria-label="Sahulat home"><Logo /></button>
          <div className="nav-r">
            <div className="nav-l">
              <button type="button" className={view === 'home' ? 'on' : ''} onClick={() => goHome()}>Home</button>
              <button type="button" onClick={() => goHome('categories')}>Services</button>
              <button type="button" onClick={() => goHome('reviews')}>Reviews</button>
              {cat && <button type="button" className={view === 'category' ? 'on' : ''} onClick={() => setView('category')}>{cat}</button>}
              {user && <button type="button" className={view === 'dash' ? 'on' : ''} onClick={goDash}>Dashboard</button>}
            </div>
            <div className="seg" role="group" aria-label="Demo accounts">
              {DEMO_ACCOUNTS.map((a) => <button key={a.email} type="button" disabled={isBusy('login')} className={user?.email === a.email ? 'on' : ''} onClick={() => signIn(a.email, a.password)}>{a.label}</button>)}
            </div>
            {user ? (
              <div className="me"><div className="avatar">{initials(user)}</div><div><div className="me-n">{user.full_name || user.email}</div><div className="me-r">{user.role}</div></div><button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>Log out</button></div>
            ) : (
              <>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openAuth('login')}>Sign in</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openAuth('customer')}>Join now</button>
              </>
            )}
          </div>
        </div>
      </header>
      <div ref={topRef} />

      {/* ============ HOME ============ */}
      {view === 'home' && (
        <>
          <section className="hero">
            <div className="wrap hero-g">
              <div>
                <span className="eyebrow">🛡️ Trusted by 48,000+ Karachi households</span>
                <h1>Book verified local experts, <em>tracked from request to done.</em></h1>
                <p className="lead">Choose a category, pick a male or female provider, schedule a time and pay online, in advance or cash on service. Every step stays on record.</p>
                <div className="hero-btns">
                  <button type="button" className="btn btn-gold btn-lg" onClick={() => goHome('categories')}>Browse services</button>
                  <button type="button" className="btn btn-out btn-lg" onClick={() => openAuth('provider')}>Join as a provider</button>
                </div>
                <div className="qpick">{CATEGORIES.map((c) => <button key={c.name} type="button" onClick={() => openCategory(c.name)}>{c.icon} {c.name}</button>)}</div>
              </div>
              <aside className="snap" aria-label="Booking preview">
                <div className="snap-top"><span className="snap-k">{latest ? 'Your latest booking' : 'Live tracking preview'}</span><span className="badge">{latest ? latest.status || 'Requested' : 'On the way'}</span></div>
                <h3>{latest ? SERVICE_MAP[latest.service_id]?.name || latest.service_id : 'Deep Cleaning'}</h3>
                <div className="snap-m">{latest ? `${latest.area} · ${bookingCode(latest)}` : 'Gulshan-e-Iqbal · SH-2026-0001'}</div>
                <Stepper status={latest ? latest.status || 'Requested' : 'On the way'} />
                <div className="snap-row"><div><b>4.8★</b><span>avg rating</span></div><div><b>100%</b><span>ID verified</span></div><div><b>24/7</b><span>support</span></div></div>
              </aside>
            </div>
          </section>

          <div className="statband"><div className="wrap statg">{STATS.map((s) => <div className="stat" key={s.l}><span className="ic">{s.i}</span><div><b>{s.n}</b><span>{s.l}</span></div></div>)}</div></div>

          <main className="wrap" style={{ flex: 1 }}>
            <section className="section" id="categories">
              <div className="sec-h"><div><h2>Choose a category</h2><p>Pick one, then choose a male or female provider and schedule a time.</p></div></div>
              <div className="cats">
                {CATEGORIES.map((c) => (
                  <button key={c.name} type="button" className={`cat ${c.cls}`} onClick={() => openCategory(c.name)}>
                    <span className="tile">{c.icon}</span><h3>{c.name}</h3><p>{c.blurb}</p>
                    <span className="go">{SERVICES.filter((s) => s.category === c.name).length} services · browse providers →</span>
                  </button>
                ))}
              </div>
            </section>

            <div className="band b1">
              <div>
                <h2>Your comfort, your choice of provider</h2>
                <p>Every category lets you choose a male or female professional. Read experience, ratings and likes before you decide.</p>
                <div className="hero-btns"><button type="button" className="btn btn-light" onClick={() => openCategory('Home Services')}>Find a provider</button><button type="button" className="btn btn-out" onClick={() => openCategory('Health')}>Health services</button></div>
              </div>
              <div className="perks"><div className="perk"><b>204+</b>Provider profiles</div><div className="perk"><b>2</b>Gender options in every category</div><div className="perk"><b>17</b>Services to choose from</div><div className="perk"><b>12</b>Karachi areas covered</div></div>
            </div>

            <section className="section">
              <div className="sec-h"><div><h2>See how Sahulat works</h2><p>A quick walkthrough from first tap to completed job.</p></div></div>
              <VideoPanel />
            </section>

            <section className="section">
              <div className="sec-h"><div><h2>Safety and trust, in numbers</h2><p>Built so you feel safe letting a provider into your home.</p></div></div>
              <div className="trust">{TRUST.map((t) => <div className="tr" key={t.t}><span className="ic">{t.i}</span><h4>{t.t}</h4><p>{t.d}</p><div className="num">{t.n}<span>{t.nl}</span></div></div>)}</div>
            </section>

            <section className="section" id="reviews">
              <div className="sec-h"><div><h2>Customer reviews</h2><p>What Karachi customers say after their jobs are completed.</p></div></div>
              <div className="rv-g">
                <div className="rv-sum">
                  <div className="rv-big">{REVIEW_SUMMARY.avg}</div><div className="star">{stars(5)}</div><div className="hint" style={{ margin: '4px 0 12px' }}>{REVIEW_SUMMARY.count} reviews</div>
                  {REVIEW_SUMMARY.bars.map(([n, pct]) => <div className="rv-row" key={n}><span>{n}★</span><div className="rv-bar"><i style={{ width: `${pct}%` }} /></div><span>{pct}%</span></div>)}
                </div>
                <div className="rv-list">
                  {allReviews.slice(0, 6).map((r) => (
                    <div className="rv" key={r.id}>
                      <div className="star">{stars(r.rating)}</div><p>“{r.text}”</p>
                      <div className="rv-by"><div className="pav" style={{ background: hue(r.name) }}>{initials(r)}</div><div><b style={{ fontSize: 13.5 }}>{r.name}</b><div className="hint">{r.service} · {r.area}</div></div></div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <div className="band b2">
              <div>
                <h2>Offer your skills. Grow your income.</h2>
                <p>Join free as a service provider, list your category and gender, and start receiving verified customer requests across Karachi.</p>
                <div className="hero-btns"><button type="button" className="btn btn-light" onClick={() => openAuth('provider')}>Join as a provider</button><button type="button" className="btn btn-out" onClick={() => openAuth('customer')}>Join as a customer</button></div>
              </div>
              <div className="perks"><div className="perk"><b>Free</b>to create your profile</div><div className="perk"><b>Weekly</b>job requests near you</div><div className="perk"><b>Verified</b>badge after review</div><div className="perk"><b>Safe</b>advance and online payments</div></div>
            </div>
          </main>
        </>
      )}

      {/* ============ CATEGORY PAGE ============ */}
      {view === 'category' && cat && (
        <>
          <section className="pagehero"><div className="wrap">
            <button type="button" className="btn btn-out btn-sm" onClick={() => goHome('categories')}>← All categories</button>
            <h1 style={{ marginTop: 14 }}>{CATEGORIES.find((c) => c.name === cat)?.icon} {cat}</h1>
            <p>Step 1: pick a service. Step 2: choose male or female. Step 3: open a profile, schedule and pay.</p>
          </div></section>
          <main className="wrap" style={{ flex: 1 }}>
            <section className="section">
              <div className="toolbar"><div className="chips">
                <button type="button" className={`chip ${svc === 'all' ? 'on' : ''}`} onClick={() => setSvc('all')}>All {cat}</button>
                {catServices.map((s) => <button key={s.id} type="button" className={`chip ${svc === s.id ? 'on' : ''}`} onClick={() => setSvc(s.id)}>{s.icon} {s.name}</button>)}
              </div></div>
              <div className="toolbar">
                <div className="gen" role="group" aria-label="Provider gender">
                  {['Any', 'Female', 'Male'].map((g) => <button key={g} type="button" className={gender === g ? 'on' : ''} onClick={() => setGender(g)}>{g === 'Any' ? 'Any gender' : `${g} provider`}</button>)}
                </div>
                <label className="hint">Sort by{' '}<select className="in" style={{ width: 'auto', padding: '6px 10px' }} value={sort} onChange={(e) => setSort(e.target.value)}><option value="rating">Top rated</option><option value="exp">Most experienced</option><option value="jobs">Most jobs done</option></select></label>
              </div>
              <p className="hint" style={{ marginBottom: 12 }}>{shown.length} providers found</p>
              {shown.length ? <div className="pgrid">{shown.map((p) => <ProviderCard key={p.provider_id} p={p} onOpen={openProvider} liked={likes.includes(p.provider_id)} onLike={toggleLike} />)}</div> : <div className="empty">No providers match yet. <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setGender('Any'); setSvc('all'); }}>Reset filters</button></div>}
            </section>
          </main>
        </>
      )}

      {/* ============ DASHBOARD ============ */}
      {view === 'dash' && (
        <>
          <section className="pagehero"><div className="wrap"><h1>{role === 'admin' ? 'Admin console' : role === 'provider' ? 'Provider workspace' : 'My Sahulat'}</h1>
            <p>{role === 'admin' ? 'Oversee every booking, complaint and provider.' : role === 'provider' ? 'Accept jobs and keep customers updated as you go.' : 'Track your bookings, payments, complaints and full history in one place.'}</p></div></section>
          <main className="wrap" style={{ flex: 1 }}>
            <section className="section">
              {checking ? <div className="empty">Loading…</div> : !user ? (
                <div className="teaser"><div><h3>Sign in to see your dashboard</h3><p className="hint">Use a demo role in the top bar or create an account.</p></div><button type="button" className="btn btn-primary" onClick={() => openAuth('login')}>Sign in</button></div>
              ) : (
                <>
                  <div className="who">
                    <div><h2>Welcome, {user.full_name || user.email}</h2><span className="role-pill">{role} view</span></div>
                    <div className="tabs" role="tablist">{tabs.map(([id, label, n]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{label}{n !== undefined && <em>{n}</em>}</button>)}</div>
                  </div>
                  <div className="kpis">{kpiItems.map(([l, v]) => <div className="kpi" key={l}><div className="kpi-l">{l}</div><div className="kpi-v">{v}</div></div>)}</div>

                  {isCustomer && tab === 'bookings' && (
                    <div className="panel">
                      <div className="toolbar"><h3>My bookings and request tracking</h3><button type="button" className="btn btn-primary btn-sm" onClick={() => goHome('categories')}>+ Book a new service</button></div>
                      <div className="toolbar">{statusChips(['All', 'Active', 'Completed', 'Cancelled'])}<input className="in" style={{ maxWidth: 260 }} value={trackQ} onChange={(e) => setTrackQ(e.target.value)} placeholder="Track by code, service or provider" aria-label="Track a request" /></div>
                      <div className="stack">
                        {loading && !bookings.length ? <div className="empty">Loading your bookings…</div> : listOrEmpty(customerRows,
                          (b) => <BookingCard key={b._id} b={b} view="customer" pay={payInfo(b)} isBusy={isBusy} onPay={payBalance} onStatus={setStatus} onComplaint={reportIssue} onReview={startReview} reviewed={reviewedIds.has(b._id)} nameOf={nameOf} />,
                          bookings.length ? 'No bookings match your filter or search.' : 'No bookings yet. Choose a category to find a provider.')}
                      </div>
                    </div>
                  )}

                  {isCustomer && tab === 'history' && (
                    <>
                      <div className="panel">
                        <div className="toolbar"><h3>Payment records</h3><span className="hint">Advance, online and cash-on-service entries</span></div>
                        {ledger.length ? (
                          <div className="tbl-w"><table className="tbl"><thead><tr><th>Date</th><th>Booking</th><th>Type</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead>
                            <tbody>{ledger.map((e, i) => { const b = bookings.find((x) => x._id === e.bookingId); return (
                              <tr key={`${e.bookingId}-${i}`}><td>{fmtDay(e.at)}</td><td><span className="bk-code">{b ? bookingCode(b) : e.bookingId}</span></td><td>{e.label}</td><td>{e.method}</td><td><strong>{pkr(e.amount)}</strong></td><td><span className={`badge ${e.status === 'Paid' ? 'paid' : 'unpaid'}`}>{e.status}</span></td></tr>); })}</tbody></table></div>
                        ) : <div className="empty">No payments recorded yet.</div>}
                      </div>
                      <div className="panel">
                        <div className="toolbar"><h3>Complete activity history</h3><span className="hint">{activity.length} events</span></div>
                        {activity.length ? <ul className="tl">{activity.map((a, i) => <li key={`${a.t}-${i}`}><span className="ti">{a.i}</span><div><b>{a.t}</b>{a.s && <small>{a.s}</small>}{a.at && <small>{fmtWhen(a.at)}</small>}</div></li>)}</ul> : <div className="empty">Your bookings, payments, complaints and reviews will appear here.</div>}
                      </div>
                    </>
                  )}

                  {isCustomer && tab === 'complaints' && (
                    <div className="panel">
                      <div className="toolbar"><h3>Report an issue</h3></div>
                      <form onSubmit={submitComplaint} className="fgrid">
                        <label className="fld"><span>Booking</span><input className="in" list="codes" required value={cDraft.bookingId} onChange={(e) => setCDraft({ ...cDraft, bookingId: e.target.value })} placeholder="e.g. SH-2026-0001" /><datalist id="codes">{bookings.map((b) => <option key={b._id} value={bookingCode(b)} />)}</datalist></label>
                        <label className="fld"><span>Subject</span><select className="in" value={cDraft.subject} onChange={(e) => setCDraft({ ...cDraft, subject: e.target.value })}>{COMPLAINT_SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></label>
                        <label className="fld full"><span>What happened?</span><textarea className="in" rows={3} value={cDraft.message} onChange={(e) => setCDraft({ ...cDraft, message: e.target.value })} placeholder="Describe the issue so support can help quickly." /></label>
                        <div className="full"><button type="submit" className="btn btn-danger" disabled={isBusy('complaint')}>{isBusy('complaint') ? 'Submitting…' : 'Submit complaint'}</button></div>
                      </form>
                      <h3 style={{ fontSize: 17, margin: '22px 0 10px', color: '#0a1f3d' }}>Previous issues and their status</h3>
                      <div className="stack">{listOrEmpty(complaints, (c) => complaintCard(c, false), 'No complaints submitted yet.')}</div>
                    </div>
                  )}

                  {isCustomer && tab === 'prefs' && (
                    <div className="panel">
                      <div className="toolbar"><h3>My preferences</h3><span className="hint">Saved on this device and used to pre-fill bookings.</span></div>
                      <div className="fgrid">
                        <label className="fld"><span>Preferred area</span><select className="in" value={prefs.area} onChange={(e) => { updatePrefs({ area: e.target.value }); setSlot((s) => ({ ...s, area: e.target.value })); }}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
                        <label className="fld"><span>Preferred time of day</span><select className="in" value={prefs.slot} onChange={(e) => { updatePrefs({ slot: e.target.value }); setSlot((s) => ({ ...s, time: e.target.value })); }}>{TIME_SLOTS.map((s) => <option key={s.label}>{s.label}</option>)}</select></label>
                        <label className="fld"><span>Preferred payment</span><select className="in" value={prefs.payment} onChange={(e) => { updatePrefs({ payment: e.target.value }); if (ONLINE_METHODS.includes(e.target.value)) setPayPick((x) => ({ ...x, method: e.target.value })); }}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
                        <label className="fld full"><span>Notes for providers</span><textarea className="in" rows={3} value={prefs.notes} onChange={(e) => updatePrefs({ notes: e.target.value })} placeholder="e.g. Please call before arriving. Prefer a female technician." />{!SEND_NOTES_TO_API && <span className="hint">Kept on this device until SEND_NOTES_TO_API is enabled.</span>}</label>
                      </div>
                    </div>
                  )}

                  {role === 'provider' && (tab === 'jobs' || tab === 'mine') && (
                    <div className="panel">
                      <div className="toolbar"><h3>{tab === 'jobs' ? 'Available jobs' : 'My jobs'}</h3><span className="hint">{tab === 'jobs' ? 'Open requests waiting for a provider.' : 'Jobs you accepted or progressed.'}</span></div>
                      <div className="stack">{listOrEmpty(tab === 'jobs' ? available : mine, (b) => <BookingCard key={b._id} b={b} view="provider" isBusy={isBusy} onStatus={setStatus} nameOf={nameOf} />, tab === 'jobs' ? 'No open jobs right now. New requests appear live.' : 'No jobs yet. Accept one from Available jobs.')}</div>
                    </div>
                  )}

                  {role === 'admin' && tab === 'bookings' && (
                    <div className="panel">
                      <div className="toolbar"><h3>All bookings ({adminRows.length})</h3><input className="in" style={{ maxWidth: 260 }} value={adminQuery} onChange={(e) => setAdminQuery(e.target.value)} placeholder="Search code, service, area, customer" aria-label="Search bookings" /></div>
                      <div style={{ marginBottom: 12 }}>{statusChips(['All', ...ALL_STATUSES])}</div>
                      {adminRows.length ? (
                        <div className="tbl-w"><table className="tbl">
                          <thead><tr><th>Booking</th><th>Service</th><th>Customer</th><th>Provider</th><th>Area</th><th>When</th><th>Price</th><th>Payment</th><th>Status</th><th>Update</th></tr></thead>
                          <tbody>{adminRows.map((b) => { const next = NEXT_STATUSES[b.status || 'Requested'] ?? []; return (
                            <tr key={b._id}>
                              <td><span className="bk-code">{bookingCode(b)}</span></td><td>{SERVICE_MAP[b.service_id]?.icon} {SERVICE_MAP[b.service_id]?.name || b.service_id}</td>
                              <td>{custName(b)}</td><td>{nameOf(b.provider_id)}</td><td>{b.area}</td><td>{fmtWhen(b.scheduled_for) || '—'}</td><td><strong>{pkr(b.quoted_price_pkr)}</strong></td>
                              <td><span className={`badge ${b.isPaid ? 'paid' : 'unpaid'}`}>{b.isPaid ? 'Paid' : 'Unpaid'}</span></td>
                              <td><span className={`badge ${b.status === 'Cancelled' ? 'cancel' : ''}`}>{b.status || 'Requested'}</span></td>
                              <td><select className="in" style={{ padding: '6px 8px', minWidth: 120 }} value="" disabled={!next.length || isBusy(`status-${b._id}`)} onChange={(e) => e.target.value && setStatus(b._id, e.target.value)} aria-label={`Update ${bookingCode(b)}`}><option value="">{next.length ? 'Change to…' : 'Final'}</option>{next.map((n) => <option key={n}>{n}</option>)}</select></td>
                            </tr>); })}</tbody></table></div>
                      ) : <div className="empty">{bookings.length ? 'No bookings match your filters.' : 'No bookings yet.'}</div>}
                    </div>
                  )}

                  {role === 'admin' && tab === 'complaints' && (
                    <div className="panel"><div className="toolbar"><h3>All complaints</h3><span className="hint">{openComplaints} not resolved</span></div><div className="stack">{listOrEmpty(complaints, (c) => complaintCard(c, true), 'No complaints have been filed.')}</div></div>
                  )}

                  {role === 'admin' && tab === 'providers' && (
                    <div className="panel"><div className="toolbar"><h3>Providers ({providers.length})</h3><span className="hint">API, newly joined and seeded profiles.</span></div>
                      <div className="stack">{providers.filter((p) => !p.seed).concat(providers.filter((p) => p.seed).slice(0, 12)).map((p) => (
                        <div key={p.provider_id} className="bk"><div className="bk-h">
                          <div className="bk-t" style={{ margin: 0 }}><div className="pav" style={{ background: hue(p.provider_id), width: 38, height: 38, fontSize: 14 }}>{initials(p)}</div><div>{p.provider_name}<div className="bk-m" style={{ fontWeight: 500 }}>{p.provider_id} · {SERVICE_MAP[p.service_id]?.name} · {genderOf(p)}</div></div></div>
                          <div className="badges"><span className={`badge ${p.verificationStatus === 'verified' ? 'ok' : 'unpaid'}`}>{p.verificationStatus}</span>{p.verificationStatus !== 'verified' && p._id && <button type="button" className="btn btn-primary btn-sm" disabled={isBusy(`verify-${p._id}`)} onClick={() => verifyProvider(p)}>Verify</button>}</div></div></div>
                      ))}</div></div>
                  )}

                  {tab === 'alerts' && (
                    <div className="panel"><div className="toolbar"><h3>Alerts</h3></div><div className="stack">{listOrEmpty(notifications, (n, i) => <div key={n._id || `${n.title}-${i}`} className="bk"><strong>{n.title}</strong><div className="bk-m">{n.message}</div></div>, 'No notifications yet.')}</div></div>
                  )}
                </>
              )}
            </section>
          </main>
        </>
      )}

      {/* ============ FOOTER ============ */}
      <footer className="foot">
        <div className="wrap">
          <div className="foot-top">
            <div><Logo dark /><p>Karachi’s trusted marketplace for verified home, health, bills and education services, with transparent tracking and secure payments.</p><div className="soc" aria-label="Social media"><span>f</span><span>in</span><span>ig</span><span>X</span></div></div>
            <div><h5>Services</h5>{CATEGORIES.map((c) => <button key={c.name} type="button" className="fl" onClick={() => openCategory(c.name)}>{c.name}</button>)}</div>
            <div><h5>Company</h5><button type="button" className="fl" onClick={() => goHome('reviews')}>Customer reviews</button><button type="button" className="fl" onClick={() => openAuth('provider')}>Become a provider</button><button type="button" className="fl" onClick={() => openAuth('customer')}>Create an account</button><button type="button" className="fl" onClick={() => (user ? goDash() : openAuth('login'))}>My dashboard</button></div>
            <div><h5>Contact</h5><a href="mailto:support@sahulat.pk">support@sahulat.pk</a><a href="tel:+920000000000">+92 300 000 0000</a><span className="fl" style={{ cursor: 'default' }}>Karachi, Sindh, Pakistan</span><span className="fl" style={{ cursor: 'default' }}>Support: 9am to 11pm, daily</span></div>
          </div>
          <div className="foot-mid"><div className="pay-b" aria-label="Payment methods"><span>JazzCash</span><span>Easypaisa</span><span>Raast</span><span>Card</span><span>Cash on service</span></div><div className="pay-b"><span>🛡️ ID-verified providers</span><span>🔒 Secure checkout</span></div></div>
          <div className="foot-bot"><span>© 2026 Sahulat. All rights reserved.</span><span>Built for Karachi · FemHack 2026</span></div>
        </div>
      </footer>

      {/* ============ MODALS ============ */}
      {modal === 'auth' && !user && (
        <Modal title={authTab === 'login' ? 'Welcome back' : 'Join Sahulat'} onClose={() => { setModal(null); setPending(null); }}>
          <div className="authtabs" role="tablist">{[['login', 'Sign in'], ['customer', 'Join as customer'], ['provider', 'Join as provider']].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={authTab === id} className={authTab === id ? 'on' : ''} onClick={() => setAuthTab(id)}>{l}</button>)}</div>
          {authTab === 'login' ? (
            <form onSubmit={(e) => { e.preventDefault(); signIn(creds.email.trim(), creds.password); }} className="fgrid">
              <label className="fld full"><span>Email</span><input className="in" type="email" required autoComplete="username" value={creds.email} onChange={(e) => setCreds({ ...creds, email: e.target.value })} /></label>
              <label className="fld full"><span>Password</span><input className="in" type="password" required autoComplete="current-password" value={creds.password} onChange={(e) => setCreds({ ...creds, password: e.target.value })} /></label>
              <div className="full"><button type="submit" className="btn btn-primary btn-block" disabled={isBusy('login')}>{isBusy('login') ? 'Signing in…' : 'Sign in'}</button></div>
              <p className="hint full">Demo roles (Customer, Provider, Admin) are in the top bar. <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal(null)}>Continue browsing</button></p>
            </form>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); register(); }} className="fgrid">
              <label className="fld full"><span>Full name</span><input className="in" required value={su.full_name} onChange={(e) => setSu({ ...su, full_name: e.target.value })} /></label>
              <label className="fld"><span>Email</span><input className="in" type="email" required value={su.email} onChange={(e) => setSu({ ...su, email: e.target.value })} /></label>
              <label className="fld"><span>Password (6+)</span><input className="in" type="password" required minLength={6} value={su.password} onChange={(e) => setSu({ ...su, password: e.target.value })} /></label>
              {authTab === 'provider' && (
                <>
                  <label className="fld"><span>Service you offer</span><select className="in" value={su.service_id} onChange={(e) => setSu({ ...su, service_id: e.target.value })}>{SERVICES.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}</select></label>
                  <label className="fld"><span>Gender</span><select className="in" value={su.gender} onChange={(e) => setSu({ ...su, gender: e.target.value })}><option>Male</option><option>Female</option></select></label>
                  <label className="fld"><span>Years of experience</span><input className="in" type="number" min="0" max="50" value={su.exp} onChange={(e) => setSu({ ...su, exp: e.target.value })} /></label>
                  <label className="fld"><span>Main area</span><select className="in" value={su.area} onChange={(e) => setSu({ ...su, area: e.target.value })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
                  <label className="fld full"><span>About you (shown on your profile)</span><textarea className="in" rows={2} value={su.bio} onChange={(e) => setSu({ ...su, bio: e.target.value })} placeholder="Skills, tools, languages, availability…" /></label>
                </>
              )}
              <div className="full"><button type="submit" className="btn btn-primary btn-block" disabled={isBusy('signup')}>{isBusy('signup') ? 'Creating account…' : `Join as ${authTab}`}</button></div>
              {authTab === 'provider' && <p className="hint full">Your profile is listed right away and shows “Pending” until an admin verifies you.</p>}
            </form>
          )}
        </Modal>
      )}

      {modal === 'provider' && chosen && isCustomer && (
        <Modal title="Schedule and pay" onClose={() => { setModal(null); setChosen(null); }}>
          <div className="prof">
            <div className="pav" style={{ background: hue(chosen.provider_id), width: 60, height: 60, fontSize: 20 }}>{initials(chosen)}</div>
            <div><strong style={{ fontSize: 18, color: '#0a1f3d' }}>{chosen.provider_name}</strong>
              <div className="bk-m">{selSrv?.icon} {selSrv?.name} · {genderOf(chosen)} · {chosen.exp ?? 3}+ yrs · <span className="star">★ {chosen.rating ?? 4.5}</span> · ♥ {baseLikes(chosen.provider_id)}</div>
              <div className="bk-m">{chosen.area || 'Karachi'} · typical price {pkr(selSrv?.min)} to {selSrv?.max.toLocaleString()}</div></div>
          </div>
          {chosen.bio && <p className="pc-b">{chosen.bio}</p>}
          <form onSubmit={(e) => { e.preventDefault(); createBooking(); }} className="fgrid">
            <label className="fld"><span>Date</span><input className="in" type="date" required min={toDateInput(new Date())} value={slot.date} onChange={(e) => setSlot({ ...slot, date: e.target.value })} /></label>
            <label className="fld"><span>Time of day</span><select className="in" value={slot.time} onChange={(e) => setSlot({ ...slot, time: e.target.value })}>{TIME_SLOTS.map((s) => <option key={s.label}>{s.label}</option>)}</select></label>
            <label className="fld"><span>Your area</span><select className="in" value={slot.area} onChange={(e) => setSlot({ ...slot, area: e.target.value })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
            <label className="fld"><span>Booked via</span><select className="in" value={slot.channel} onChange={(e) => setSlot({ ...slot, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <div className="full stack" role="radiogroup" aria-label="Payment option">
              <span style={{ fontSize: 12.5, fontWeight: 600, color: '#3b4d63' }}>How would you like to pay?</span>
              {PAY_MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={payPick.mode === m.id} className={`pm ${payPick.mode === m.id ? 'on' : ''}`} onClick={() => setPayPick({ ...payPick, mode: m.id })}><span className="rd" /><div><b>{m.title}</b><span>{m.sub}</span></div></button>)}
            </div>
            {payPick.mode !== 'cod' && <label className="fld full"><span>Online payment method</span><select className="in" value={payPick.method} onChange={(e) => setPayPick({ ...payPick, method: e.target.value })}>{ONLINE_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>}
            <div className="full sum">
              <div><span>Estimated service price (from)</span><span>{pkr(estTotal)}</span></div>
              <div><span>{payPick.mode === 'cod' ? 'Pay now' : payPick.mode === 'advance' ? `Advance now (${ADVANCE_PCT}%)` : 'Pay now'}</span><span>{pkr(payPick.mode === 'cod' ? 0 : payPick.mode === 'advance' ? estAdvance : estTotal)}</span></div>
              <div className="t"><span>{payPick.mode === 'full' ? 'Balance' : 'Balance on service'}</span><span>{pkr(payPick.mode === 'full' ? 0 : estTotal - (payPick.mode === 'advance' ? estAdvance : 0))}</span></div>
              <span className="hint">The final price is confirmed when your booking is created.</span>
            </div>
            {prefs.notes.trim() && <p className="hint full">Your saved note: “{prefs.notes.trim()}”{!SEND_NOTES_TO_API && ' (not sent yet)'}</p>}
            <div className="full"><button type="submit" className="btn btn-primary btn-block btn-lg" disabled={isBusy('create')}>{isBusy('create') ? 'Placing order…' : payPick.mode === 'cod' ? 'Place order (cash on service)' : 'Place order and pay'}</button></div>
          </form>
        </Modal>
      )}

      {modal === 'thanks' && thanks && (
        <Modal title="Order placed" onClose={() => setModal(null)}>
          <div className="thx"><div className="ok">✓</div><h3>Thank you for your order!</h3><p className="hint" style={{ margin: '6px 0 0' }}>{thanks.provider} has been notified and will confirm shortly.</p></div>
          <div className="sum">
            <div><span>Booking code</span><b>{thanks.code}</b></div><div><span>Service</span><span>{thanks.service}</span></div><div><span>Provider</span><span>{thanks.provider}</span></div>
            <div><span>Scheduled</span><span>{fmtWhen(thanks.when)}</span></div><div><span>Area</span><span>{thanks.area}</span></div>
            <div><span>Payment</span><span>{thanks.mode === 'cod' ? 'Cash on service' : thanks.mode === 'advance' ? `Advance via ${thanks.method}` : `Full via ${thanks.method}`}</span></div>
            <div><span>Paid now</span><span>{pkr(thanks.paid)}</span></div><div className="t"><span>Balance due</span><span>{pkr(thanks.due)}</span></div>
          </div>
          <div className="hero-btns"><button type="button" className="btn btn-primary" onClick={() => { setModal(null); setTab('bookings'); goDash(); }}>Track my booking</button><button type="button" className="btn btn-ghost" onClick={() => { setModal(null); goHome('categories'); }}>Book another service</button></div>
        </Modal>
      )}

      {modal === 'review' && rv.b && (
        <Modal title="Rate your service" onClose={() => setModal(null)}>
          <div className="bk-m">{SERVICE_MAP[rv.b.service_id]?.name} · {nameOf(rv.b.provider_id)} · {bookingCode(rv.b)}</div>
          <div className="chips" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rv.rating === n} className={`chip ${rv.rating === n ? 'on' : ''}`} onClick={() => setRv({ ...rv, rating: n })}>{n} ★</button>)}</div>
          <textarea className="in" rows={3} value={rv.text} onChange={(e) => setRv({ ...rv, text: e.target.value })} placeholder="How was the service?" aria-label="Your review" />
          <button type="button" className="btn btn-primary btn-block" onClick={submitReview}>Submit review</button>
        </Modal>
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
            <span>{t.text}</span><button type="button" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))} aria-label="Dismiss">×</button>
          </div>
        ))}
      </div>
    </div>
  );
}