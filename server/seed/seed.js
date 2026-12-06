require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const User = require('../models/User');
const Service = require('../models/Service');
const Provider = require('../models/Provider');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');

function parseSimpleCsv(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const row = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx] ?? '';
    });
    return row;
  });
}

async function seedDatabase() {
  try {
    await connectDB();

    const hashedPassword = await bcrypt.hash('Sahulat@123', 10);

    // 1. Seed demo users for each role (Customer, Provider, Admin)
    const demoUsers = [
      {
        customer_id: 'C00001',
        full_name: 'Areeba Memon',
        gender: 'F',
        email: 'customer@sahulat.pk',
        password: hashedPassword,
        phone: '0348-2721960',
        area: 'North Nazimabad',
        city: 'Karachi',
        preferred_language: 'English',
        role: 'customer',
        walletBalance: 25000,
      },
      {
        customer_id: 'C99991',
        full_name: 'Bilal Ahmed (Provider)',
        gender: 'M',
        email: 'provider@sahulat.pk',
        password: hashedPassword,
        phone: '0300-1112233',
        area: 'Gulshan-e-Iqbal',
        city: 'Karachi',
        preferred_language: 'Roman Urdu',
        role: 'provider',
        walletBalance: 5000,
      },
      {
        customer_id: 'C99999',
        full_name: 'Sahulat Admin',
        gender: 'Other',
        email: 'admin@sahulat.pk',
        password: hashedPassword,
        phone: '0321-0000000',
        area: 'Clifton',
        city: 'Karachi',
        preferred_language: 'English',
        role: 'admin',
        walletBalance: 0,
      },
    ];

    for (const u of demoUsers) {
      await User.findOneAndUpdate({ email: u.email }, { $set: u }, { upsert: true, new: true });
    }

    const providerUser = await User.findOne({ email: 'provider@sahulat.pk' });

    // 2. Seed sample services (matches service_id format S001, S002...)
    const defaultServices = [
      {
        service_id: 'S001',
        title: 'AC Servicing & Repair',
        category: 'Home Services',
        description: 'Deep cleaning, gas check, and cooling diagnostics.',
        min_price_pkr: 2000,
        max_price_pkr: 6500,
      },
      {
        service_id: 'S002',
        title: 'Home Plumbing & Leak Fix',
        category: 'Home Services',
        description: 'Pipe repair, tap installation, and drainage unblocking.',
        min_price_pkr: 1500,
        max_price_pkr: 5000,
      },
      {
        service_id: 'S003',
        title: 'Home Nursing & Vitals Check',
        category: 'Health Appointments',
        description: 'Qualified home nursing support and routine vitals monitoring.',
        min_price_pkr: 2500,
        max_price_pkr: 8000,
      },
      {
        service_id: 'S004',
        title: 'Math & Science Home Tutoring',
        category: 'Tutoring',
        description: 'One-on-one tutoring sessions for school and college students.',
        min_price_pkr: 1200,
        max_price_pkr: 4000,
      },
    ];

    for (const svc of defaultServices) {
      await Service.findOneAndUpdate(
        { service_id: svc.service_id },
        { $set: svc },
        { upsert: true, new: true }
      );
    }

    // 3. Seed a verified provider profile linked to provider@sahulat.pk
    await Provider.findOneAndUpdate(
      { provider_id: 'P0001' },
      {
        $set: {
          provider_id: 'P0001',
          userId: providerUser._id,
          service_id: 'S001',
          areas_served: ['Gulshan-e-Iqbal', 'North Nazimabad', 'Gulistan-e-Johar', 'DHA'],
          rating: 4.8,
          review_count: 24,
          verificationStatus: 'verified',
          documents: [
            {
              originalName: 'cnic-sample.pdf',
              fileName: 'cnic-sample.pdf',
              filePath: 'uploads/cnic-sample.pdf',
              mimeType: 'application/pdf',
              size: 10240,
            },
          ],
        },
      },
      { upsert: true, new: true }
    );

    // 4. Optional: import up to 100 clean customers, bookings, and payments if CSV files exist in data-pack/
    const cleanDir = path.join(__dirname, '..', 'data-pack', 'clean');
    const cleanCustomers = parseSimpleCsv(path.join(cleanDir, 'customers.csv')).slice(0, 100);
    for (const c of cleanCustomers) {
      if (!c.email || !c.customer_id) continue;
      await User.findOneAndUpdate(
        { email: c.email.toLowerCase() },
        {
          $setOnInsert: {
            customer_id: c.customer_id,
            full_name: c.full_name || 'Sahulat Customer',
            gender: ['F', 'M'].includes(c.gender) ? c.gender : 'Other',
            email: c.email.toLowerCase(),
            password: hashedPassword,
            phone: c.phone || '',
            area: c.area || 'Karachi',
            city: c.city || 'Karachi',
            preferred_language: ['English', 'Urdu', 'Roman Urdu'].includes(c.preferred_language)
              ? c.preferred_language
              : 'English',
            role: 'customer',
            walletBalance: 10000,
          },
        },
        { upsert: true }
      );
    }

    const cleanBookings = parseSimpleCsv(path.join(cleanDir, 'bookings.csv')).slice(0, 100);
    for (let i = 0; i < cleanBookings.length; i++) {
      const b = cleanBookings[i];
      if (!b.booking_id) continue;
      const trackingNumber = `SH-2026-${String(i + 1).padStart(4, '0')}`;
      const validStatuses = [
        'Requested',
        'Accepted',
        'On the way',
        'In Progress',
        'Completed',
        'Cancelled',
      ];
      const status = validStatuses.includes(b.status) ? b.status : 'Requested';
      const price = Number(b.quoted_price_pkr) || 2500;

      await Booking.findOneAndUpdate(
        { booking_id: b.booking_id },
        {
          $setOnInsert: {
            booking_id: b.booking_id,
            trackingNumber,
            customer_id: b.customer_id || 'C00001',
            provider_id: b.provider_id || 'P0001',
            service_id: b.service_id || 'S001',
            area: b.area || 'Gulshan-e-Iqbal',
            booked_at: b.booked_at ? new Date(b.booked_at) : new Date(),
            scheduled_for: b.scheduled_for ? new Date(b.scheduled_for) : new Date(),
            status,
            quoted_price_pkr: price,
            channel: b.channel || 'App',
            statusHistory: [
              {
                status: 'Requested',
                changedAt: b.booked_at ? new Date(b.booked_at) : new Date(),
                note: 'Initial booking created',
              },
            ],
          },
        },
        { upsert: true }
      );
    }

    const cleanPayments = parseSimpleCsv(path.join(cleanDir, 'payments.csv')).slice(0, 100);
    for (const p of cleanPayments) {
      if (!p.payment_id || !p.booking_id) continue;
      const validMethods = ['Wallet', 'Card', 'JazzCash', 'EasyPaisa', 'Cash on Service'];
      const method = validMethods.includes(p.method) ? p.method : 'Wallet';
      await Payment.findOneAndUpdate(
        { payment_id: p.payment_id },
        {
          $setOnInsert: {
            payment_id: p.payment_id,
            booking_id: p.booking_id,
            method,
            amount_pkr: Number(p.amount_pkr) || 2000,
            paid_at: p.paid_at ? new Date(p.paid_at) : new Date(),
            is_flagged_fraud: Number(p.is_flagged_fraud) === 1 ? 1 : 0,
          },
        },
        { upsert: true }
      );
    }

    console.log('Seed completed successfully.');
    console.log('Demo logins (password: Sahulat@123):');
    console.log('  Customer -> customer@sahulat.pk');
    console.log('  Provider -> provider@sahulat.pk');
    console.log('  Admin    -> admin@sahulat.pk');
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seedDatabase();