import type { Knex } from 'knex';
import { runMigrations } from './schema.js';

/**
 * Deterministic Mulberry32 PRNG so seed data is 100% reproducible
 * across SQLite (dev/test) and PostgreSQL (production demo).
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const index = Math.floor(rng() * items.length);
  return items[index]!;
}

function pickWeighted<T>(rng: () => number, items: ReadonlyArray<{ value: T; weight: number }>): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let target = rng() * total;
  for (const item of items) {
    target -= item.weight;
    if (target <= 0) {
      return item.value;
    }
  }
  return items[items.length - 1]!.value;
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function pad4(num: number): string {
  return String(num).padStart(4, '0');
}

function pad5(num: number): string {
  return String(num).padStart(5, '0');
}

const BRANCH_SEED = [
  {
    id: 1,
    branch_code: 'BR-LON-01',
    branch_name: 'London Canary Wharf',
    region: 'London',
    city: 'London',
    manager_name: 'Eleanor Vance',
    opened_date: '2016-03-14',
    baseRejectionRate: 0.11
  },
  {
    id: 2,
    branch_code: 'BR-MAN-02',
    branch_name: 'Manchester Deansgate',
    region: 'North West',
    city: 'Manchester',
    manager_name: 'David Okonkwo',
    opened_date: '2017-07-01',
    baseRejectionRate: 0.28
  },
  {
    id: 3,
    branch_code: 'BR-EDI-03',
    branch_name: 'Edinburgh Princes St',
    region: 'Scotland',
    city: 'Edinburgh',
    manager_name: 'Fiona MacLeod',
    opened_date: '2018-02-19',
    baseRejectionRate: 0.14
  },
  {
    id: 4,
    branch_code: 'BR-BIR-04',
    branch_name: 'Birmingham Colmore',
    region: 'Midlands',
    city: 'Birmingham',
    manager_name: 'Rajesh Patel',
    opened_date: '2018-09-10',
    baseRejectionRate: 0.34
  },
  {
    id: 5,
    branch_code: 'BR-BRI-05',
    branch_name: 'Bristol Harbourside',
    region: 'South West',
    city: 'Bristol',
    manager_name: 'Hannah Lindholm',
    opened_date: '2019-05-22',
    baseRejectionRate: 0.19
  },
  {
    id: 6,
    branch_code: 'BR-LEE-06',
    branch_name: 'Leeds Briggate',
    region: 'Yorkshire',
    city: 'Leeds',
    manager_name: 'Marcus Gallagher',
    opened_date: '2020-01-13',
    baseRejectionRate: 0.25
  },
  {
    id: 7,
    branch_code: 'BR-GLA-07',
    branch_name: 'Glasgow Buchanan',
    region: 'Scotland',
    city: 'Glasgow',
    manager_name: 'Claire Robertson',
    opened_date: '2020-11-04',
    baseRejectionRate: 0.16
  },
  {
    id: 8,
    branch_code: 'BR-CAR-08',
    branch_name: 'Cardiff Bay',
    region: 'Wales',
    city: 'Cardiff',
    manager_name: 'Owen Pritchard',
    opened_date: '2021-04-18',
    baseRejectionRate: 0.22
  }
] as const;

const RETAIL_NAMES = [
  'Amelia Thornton',
  'Liam Henderson',
  'Priya Nair',
  'Noah Gallagher',
  'Sofia Morales',
  'Oliver Bennett',
  'Chloe Takahashi',
  'Ethan Kowalski',
  'Maya Al-Mansoor',
  'Lucas Beaumont',
  'Zara Osei',
  'Daniel Petrov',
  'Grace Chen',
  'Samuel Adeyemi',
  'Isla Campbell',
  'Aiden Brooks',
  'Nadia Benali',
  'Henry Foster',
  'Freya Lindqvist',
  'Mateo Alvarez',
  'Ruby Jenkins',
  'Jack Murphy',
  'Ananya Sharma',
  'Theo Papadopoulos'
] as const;

const SME_NAMES = [
  'Northstar Precision Components Ltd',
  'Harbourline Craft Roasters Ltd',
  'Thames Valley Solar Systems',
  'Caledonia Cold-Chain Logistics',
  'Redbrick Architectural Studio',
  'Pennine Medical Supplies Ltd',
  'Severn Organic Foods Group',
  'BrightSpark Robotics UK',
  'Yorkshire Timber & Joinery',
  'Clyde Marine Engineering',
  'Midlands Packaging Solutions',
  'Cardiff CleanTech Labs',
  'Soho Digital Media Collective',
  'Avon Precision Hydraulics',
  'Lothian Biotech Diagnostics',
  'Peak District Textiles Ltd',
  'Mersey Freight & Customs',
  'Bristol Urban Mobility Co'
] as const;

const CORPORATE_NAMES = [
  'Meridian Global Infrastructure PLC',
  'Albion Energy & Grid Holdings',
  'Vanguard Aerospace Manufacturing',
  'Sterling Maritime Logistics Group',
  'Sovereign Pharmaceuticals International',
  'Atlas Cloud & Telecom Systems',
  'Crown National Retail Holdings',
  'Helios Renewable Capital PLC',
  'Caledonian Heavy Industries',
  'Thames Institutional Treasury Ltd'
] as const;

const WEALTH_NAMES = [
  'Victoria Ashworth Family Office',
  'Dr. Arvind Subramanian',
  'Lord Alistair Sinclair',
  'Catherine & James Sterling',
  'Dr. Mei-Ling Zhou',
  'Sebastian Von Berg',
  'Eleanor Pemberton Trust',
  'Tariq Al-Rashid Holdings'
] as const;

const CHANNELS = ['Mobile App', 'Web Portal', 'Branch', 'Relationship Manager'] as const;

const REJECTION_REASONS = [
  'Incomplete KYC Documentation',
  'Credit Score Below Threshold',
  'Unverified Business Financials',
  'Sanctions / PEP Screening Flag',
  'High Fraud Risk Score',
  'Proof of Address Mismatch'
] as const;

const TRANSACTION_TYPES = [
  'Wire Transfer',
  'Card Payment',
  'Direct Debit',
  'ACH Deposit',
  'FX Settlement',
  'Loan Disbursement'
] as const;

const MERCHANT_CATEGORIES = [
  'Trade Finance',
  'Payroll & HR',
  'Retail Commerce',
  'Cloud & SaaS',
  'Commercial Real Estate',
  'Treasury Operations',
  'Supply Chain & Logistics',
  'Professional Services'
] as const;

const APPLICANT_FIRST = [
  'Aarav', 'Beatrice', 'Callum', 'Daria', 'Elliot', 'Fatima', 'George', 'Helena',
  'Ibrahim', 'Jasmine', 'Kieran', 'Layla', 'Malcolm', 'Niamh', 'Oscar', 'Phoebe',
  'Quentin', 'Roshni', 'Sebastian', 'Tessa', 'Umar', 'Valerie', 'William', 'Yuki'
] as const;

const APPLICANT_LAST = [
  'Abbott', 'Bhatia', 'Carlisle', 'Davenport', 'Edwards', 'Farooq', 'Grant', 'Hayes',
  'Irvine', 'Joshi', 'Kerr', 'Lawson', 'Mercer', 'Novak', 'Okafor', 'Pearson',
  'Quinn', 'Reynolds', 'Sato', 'Turnbull', 'Upton', 'Vargas', 'Walsh', 'Young'
] as const;

const COMPANY_SUFFIXES = ['Ltd', 'Group', 'Holdings', 'Solutions', 'Ventures', 'Partners'] as const;

export interface SeedSummary {
  branches: number;
  customers: number;
  onboardingApplications: number;
  transactions: number;
}

export async function runSeed(db: Knex): Promise<SeedSummary> {
  await runMigrations(db);

  // Clear existing data in FK-safe order
  await db('transactions').del();
  await db('onboarding_applications').del();
  await db('customers').del();
  await db('branches').del();

  const rng = createSeededRandom(20250401);

  // 1. Insert Branches
  const branchRows = BRANCH_SEED.map(({ baseRejectionRate: _rate, ...rest }) => rest);
  await db('branches').insert(branchRows);

  // 2. Insert 60 Customers (24 Retail, 18 SME, 10 Corporate, 8 Wealth)
  interface CustomerSeedRow {
    id: number;
    customer_code: string;
    full_name: string;
    segment: 'Retail' | 'SME' | 'Corporate' | 'Wealth';
    branch_id: number;
    risk_tier: 'Low' | 'Medium' | 'High';
    kyc_status: 'Verified' | 'Pending Review' | 'Enhanced Due Diligence';
    created_at: string;
  }

  const customers: CustomerSeedRow[] = [];
  let customerId = 1;

  const pushCustomers = (
    names: readonly string[],
    segment: CustomerSeedRow['segment']
  ): void => {
    for (const fullName of names) {
      const branch = pick(rng, BRANCH_SEED);
      const year = 2021 + Math.floor(rng() * 4);
      const month = 1 + Math.floor(rng() * 12);
      const day = 1 + Math.floor(rng() * 28);

      const riskTier = pickWeighted(rng, [
        { value: 'Low' as const, weight: segment === 'Retail' ? 70 : 55 },
        { value: 'Medium' as const, weight: 28 },
        { value: 'High' as const, weight: segment === 'Retail' ? 2 : 17 }
      ]);

      const kycStatus =
        riskTier === 'High'
          ? 'Enhanced Due Diligence'
          : rng() < 0.92
            ? 'Verified'
            : 'Pending Review';

      customers.push({
        id: customerId,
        customer_code: `CUST-${1000 + customerId}`,
        full_name: fullName,
        segment,
        branch_id: branch.id,
        risk_tier: riskTier,
        kyc_status: kycStatus,
        created_at: `${year}-${pad2(month)}-${pad2(day)}`
      });
      customerId += 1;
    }
  };

  pushCustomers(RETAIL_NAMES, 'Retail');
  pushCustomers(SME_NAMES, 'SME');
  pushCustomers(CORPORATE_NAMES, 'Corporate');
  pushCustomers(WEALTH_NAMES, 'Wealth');

  await db('customers').insert(customers);

  // 3. Insert 300 Onboarding Applications across 2025-01 to 2025-12
  interface OnboardingRow {
    id: number;
    application_code: string;
    customer_name: string;
    customer_segment: 'Retail' | 'SME' | 'Corporate' | 'Wealth';
    branch_id: number;
    channel: string;
    status: 'Approved' | 'Rejected' | 'Pending' | 'In Review';
    rejection_reason: string | null;
    application_date: string;
    application_month: string;
    processing_days: number;
    requested_credit_limit: number;
  }

  const onboardingRows: OnboardingRow[] = [];
  const monthlyCounts = [18, 20, 23, 25, 24, 27, 26, 22, 28, 30, 29, 28]; // Sums to 300
  let appSeq = 1;

  for (let mIndex = 0; mIndex < 12; mIndex++) {
    const monthNum = mIndex + 1;
    const countForMonth = monthlyCounts[mIndex]!;

    for (let i = 0; i < countForMonth; i++) {
      const segment = pickWeighted(rng, [
        { value: 'Retail' as const, weight: 46 },
        { value: 'SME' as const, weight: 32 },
        { value: 'Corporate' as const, weight: 12 },
        { value: 'Wealth' as const, weight: 10 }
      ]);

      const branch = pick(rng, BRANCH_SEED);
      const day = 1 + Math.floor(rng() * 28);
      const appMonth = `2025-${pad2(monthNum)}`;
      const appDate = `${appMonth}-${pad2(day)}`;

      // Determine realistic status using branch base rejection rate + segment risk adjustment
      const segmentRejectAdj =
        segment === 'SME' ? 0.04 : segment === 'Corporate' ? -0.02 : segment === 'Wealth' ? -0.05 : 0;
      const rejectProb = Math.min(0.48, Math.max(0.05, branch.baseRejectionRate + segmentRejectAdj));
      const pendingProb = monthNum >= 11 ? 0.14 : 0.05;
      const inReviewProb = monthNum >= 11 ? 0.10 : 0.04;

      const roll = rng();
      let status: OnboardingRow['status'] = 'Approved';
      if (roll < rejectProb) {
        status = 'Rejected';
      } else if (roll < rejectProb + pendingProb) {
        status = 'Pending';
      } else if (roll < rejectProb + pendingProb + inReviewProb) {
        status = 'In Review';
      }

      const channel =
        segment === 'Retail'
          ? pickWeighted(rng, [
              { value: 'Mobile App', weight: 55 },
              { value: 'Web Portal', weight: 28 },
              { value: 'Branch', weight: 17 }
            ])
          : segment === 'SME'
            ? pickWeighted(rng, [
                { value: 'Web Portal', weight: 42 },
                { value: 'Branch', weight: 33 },
                { value: 'Relationship Manager', weight: 25 }
              ])
            : pickWeighted(rng, [
                { value: 'Relationship Manager', weight: 65 },
                { value: 'Branch', weight: 20 },
                { value: 'Web Portal', weight: 15 }
              ]);

      const first = pick(rng, APPLICANT_FIRST);
      const last = pick(rng, APPLICANT_LAST);
      const applicantName =
        segment === 'SME' || segment === 'Corporate'
          ? `${last} ${pick(rng, COMPANY_SUFFIXES)}`
          : `${first} ${last}`;

      const processingDays =
        segment === 'Retail'
          ? 1 + Math.floor(rng() * 5)
          : segment === 'SME'
            ? 4 + Math.floor(rng() * 10)
            : 7 + Math.floor(rng() * 16);

      const creditLimitBase =
        segment === 'Retail'
          ? 2500 + rng() * 17500
          : segment === 'SME'
            ? 25000 + rng() * 175000
            : segment === 'Wealth'
              ? 100000 + rng() * 400000
              : 250000 + rng() * 1750000;

      onboardingRows.push({
        id: appSeq,
        application_code: `APP-2025-${pad4(appSeq)}`,
        customer_name: applicantName,
        customer_segment: segment,
        branch_id: branch.id,
        channel: channel ?? pick(rng, CHANNELS),
        status,
        rejection_reason: status === 'Rejected' ? pick(rng, REJECTION_REASONS) : null,
        application_date: appDate,
        application_month: appMonth,
        processing_days: processingDays,
        requested_credit_limit: Math.round(creditLimitBase / 100) * 100
      });

      appSeq += 1;
    }
  }

  // Insert in chunks of 100 for cross-dialect (SQLite/PostgreSQL) batch safety
  for (let i = 0; i < onboardingRows.length; i += 100) {
    await db('onboarding_applications').insert(onboardingRows.slice(i, i + 100));
  }

  // 4. Insert 600 Transactions across 2025-01 to 2025-12
  interface TransactionRow {
    id: number;
    transaction_code: string;
    customer_id: number;
    branch_id: number;
    transaction_type: string;
    direction: 'Credit' | 'Debit';
    amount: number;
    currency: string;
    status: 'Completed' | 'Flagged' | 'Reversed';
    transaction_date: string;
    transaction_month: string;
    merchant_category: string;
  }

  const transactionRows: TransactionRow[] = [];
  for (let txSeq = 1; txSeq <= 600; txSeq++) {
    // Slightly weight corporate & top wealth customers so top-5 rankings are rich and clear
    const customer = pickWeighted(
      rng,
      customers.map((c) => ({
        value: c,
        weight:
          c.segment === 'Corporate'
            ? 2.2
            : c.segment === 'Wealth'
              ? 1.7
              : c.segment === 'SME'
                ? 1.4
                : 1.0
      }))
    );

    const monthNum = 1 + Math.floor(rng() * 12);
    const day = 1 + Math.floor(rng() * 28);
    const txMonth = `2025-${pad2(monthNum)}`;
    const txDate = `${txMonth}-${pad2(day)}`;

    const txType =
      customer.segment === 'Retail'
        ? pickWeighted(rng, [
            { value: 'Card Payment', weight: 50 },
            { value: 'Direct Debit', weight: 25 },
            { value: 'ACH Deposit', weight: 20 },
            { value: 'Wire Transfer', weight: 5 }
          ])
        : customer.segment === 'SME'
          ? pickWeighted(rng, [
              { value: 'Wire Transfer', weight: 34 },
              { value: 'ACH Deposit', weight: 28 },
              { value: 'Card Payment', weight: 20 },
              { value: 'Loan Disbursement', weight: 10 },
              { value: 'FX Settlement', weight: 8 }
            ])
          : pickWeighted(rng, [
              { value: 'Wire Transfer', weight: 40 },
              { value: 'FX Settlement', weight: 25 },
              { value: 'Loan Disbursement', weight: 15 },
              { value: 'ACH Deposit', weight: 20 }
            ]);

    const amountBase =
      customer.segment === 'Retail'
        ? 45 + rng() * 3200
        : customer.segment === 'SME'
          ? 2500 + rng() * 48000
          : customer.segment === 'Wealth'
            ? 15000 + rng() * 165000
            : 45000 + rng() * 380000;

    // Slight Q4 uplift for realistic seasonal trend
    const seasonalMultiplier = monthNum >= 10 ? 1.18 : monthNum >= 7 ? 1.06 : 1.0;
    const amount = Math.round(amountBase * seasonalMultiplier * 100) / 100;

    const status = pickWeighted(rng, [
      { value: 'Completed' as const, weight: 92 },
      { value: 'Flagged' as const, weight: 5 },
      { value: 'Reversed' as const, weight: 3 }
    ]);

    transactionRows.push({
      id: txSeq,
      transaction_code: `TXN-2025-${pad5(txSeq)}`,
      customer_id: customer.id,
      branch_id: customer.branch_id,
      transaction_type: txType ?? pick(rng, TRANSACTION_TYPES),
      direction: rng() < 0.54 ? 'Credit' : 'Debit',
      amount,
      currency: 'USD',
      status,
      transaction_date: txDate,
      transaction_month: txMonth,
      merchant_category: pick(rng, MERCHANT_CATEGORIES)
    });
  }

  for (let i = 0; i < transactionRows.length; i += 100) {
    await db('transactions').insert(transactionRows.slice(i, i + 100));
  }

  // Advance PostgreSQL sequences if running against PostgreSQL (no-op on SQLite)
  if (db.client.config.client === 'pg') {
    for (const table of ['branches', 'customers', 'onboarding_applications', 'transactions']) {
      await db.raw(
        `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), true)`
      );
    }
  }

  return {
    branches: branchRows.length,
    customers: customers.length,
    onboardingApplications: onboardingRows.length,
    transactions: transactionRows.length
  };
}
