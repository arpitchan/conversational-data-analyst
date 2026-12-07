import type { Knex } from 'knex';
import type { TableSchema } from '@analyst/shared';

export const ALLOWED_TABLES = [
  'branches',
  'customers',
  'onboarding_applications',
  'transactions'
] as const;

export type AllowedTableName = (typeof ALLOWED_TABLES)[number];

export const BANKING_SCHEMA_CATALOG: Array<Omit<TableSchema, 'rowCount'>> = [
  {
    name: 'branches',
    displayName: 'Branches',
    description: 'Regional banking branches, managers, and branch network metadata.',
    columns: [
      { name: 'id', type: 'integer', description: 'Primary key' },
      { name: 'branch_code', type: 'string', description: 'Unique branch code', exampleValues: ['BR-LON-01', 'BR-MAN-02'] },
      { name: 'branch_name', type: 'string', description: 'Branch display name', exampleValues: ['London Canary Wharf', 'Manchester Deansgate'] },
      { name: 'region', type: 'string', description: 'Geographic region', exampleValues: ['London', 'North West', 'Scotland', 'Midlands'] },
      { name: 'city', type: 'string', description: 'City where the branch operates' },
      { name: 'manager_name', type: 'string', description: 'Branch manager full name' },
      { name: 'opened_date', type: 'date', description: 'Date branch opened (YYYY-MM-DD)' }
    ]
  },
  {
    name: 'customers',
    displayName: 'Customers',
    description: 'Active retail, SME, corporate, and wealth banking customers linked to home branches.',
    columns: [
      { name: 'id', type: 'integer', description: 'Primary key' },
      { name: 'customer_code', type: 'string', description: 'Unique customer code', exampleValues: ['CUST-1001'] },
      { name: 'full_name', type: 'string', description: 'Customer or business legal name' },
      { name: 'segment', type: 'string', description: 'Customer segment', exampleValues: ['Retail', 'SME', 'Corporate', 'Wealth'] },
      { name: 'branch_id', type: 'integer', description: 'Foreign key to branches.id' },
      { name: 'risk_tier', type: 'string', description: 'Compliance risk tier', exampleValues: ['Low', 'Medium', 'High'] },
      { name: 'kyc_status', type: 'string', description: 'KYC verification status', exampleValues: ['Verified', 'Pending Review', 'Enhanced Due Diligence'] },
      { name: 'created_at', type: 'date', description: 'Account creation date (YYYY-MM-DD)' }
    ]
  },
  {
    name: 'onboarding_applications',
    displayName: 'Onboarding Applications',
    description: 'Customer onboarding pipeline across segments, channels, branches, statuses, and rejection reasons.',
    columns: [
      { name: 'id', type: 'integer', description: 'Primary key' },
      { name: 'application_code', type: 'string', description: 'Unique application identifier', exampleValues: ['APP-2025-0001'] },
      { name: 'customer_name', type: 'string', description: 'Applicant name' },
      { name: 'customer_segment', type: 'string', description: 'Applicant segment', exampleValues: ['Retail', 'SME', 'Corporate', 'Wealth'] },
      { name: 'branch_id', type: 'integer', description: 'Foreign key to branches.id' },
      { name: 'channel', type: 'string', description: 'Submission channel', exampleValues: ['Mobile App', 'Web Portal', 'Branch', 'Relationship Manager'] },
      { name: 'status', type: 'string', description: 'Application decision status', exampleValues: ['Approved', 'Rejected', 'Pending', 'In Review'] },
      { name: 'rejection_reason', type: 'string', description: 'Reason when status is Rejected (nullable)' },
      { name: 'application_date', type: 'date', description: 'Submission date (YYYY-MM-DD)' },
      { name: 'application_month', type: 'string', description: 'Submission month (YYYY-MM)' },
      { name: 'processing_days', type: 'integer', description: 'Days taken to process application' },
      { name: 'requested_credit_limit', type: 'decimal', description: 'Requested credit limit in USD' }
    ]
  },
  {
    name: 'transactions',
    displayName: 'Transactions',
    description: 'Customer payment, wire, card, deposit, FX, and loan transactions across branches.',
    columns: [
      { name: 'id', type: 'integer', description: 'Primary key' },
      { name: 'transaction_code', type: 'string', description: 'Unique transaction reference', exampleValues: ['TXN-2025-00001'] },
      { name: 'customer_id', type: 'integer', description: 'Foreign key to customers.id' },
      { name: 'branch_id', type: 'integer', description: 'Foreign key to branches.id' },
      { name: 'transaction_type', type: 'string', description: 'Payment rail or product', exampleValues: ['Wire Transfer', 'Card Payment', 'Direct Debit', 'ACH Deposit', 'FX Settlement', 'Loan Disbursement'] },
      { name: 'direction', type: 'string', description: 'Credit or Debit', exampleValues: ['Credit', 'Debit'] },
      { name: 'amount', type: 'decimal', description: 'Transaction amount in USD' },
      { name: 'currency', type: 'string', description: 'ISO currency code', exampleValues: ['USD'] },
      { name: 'status', type: 'string', description: 'Settlement status', exampleValues: ['Completed', 'Flagged', 'Reversed'] },
      { name: 'transaction_date', type: 'date', description: 'Transaction date (YYYY-MM-DD)' },
      { name: 'transaction_month', type: 'string', description: 'Transaction month (YYYY-MM)' },
      { name: 'merchant_category', type: 'string', description: 'Business or merchant category' }
    ]
  }
];

export const ALLOWED_COLUMNS_BY_TABLE: Record<AllowedTableName, ReadonlySet<string>> = {
  branches: new Set(BANKING_SCHEMA_CATALOG[0]!.columns.map((c) => c.name)),
  customers: new Set(BANKING_SCHEMA_CATALOG[1]!.columns.map((c) => c.name)),
  onboarding_applications: new Set(BANKING_SCHEMA_CATALOG[2]!.columns.map((c) => c.name)),
  transactions: new Set(BANKING_SCHEMA_CATALOG[3]!.columns.map((c) => c.name))
};

export async function runMigrations(db: Knex): Promise<void> {
  if (!(await db.schema.hasTable('branches'))) {
    await db.schema.createTable('branches', (table) => {
      table.increments('id').primary();
      table.string('branch_code', 32).notNullable().unique();
      table.string('branch_name', 120).notNullable();
      table.string('region', 64).notNullable();
      table.string('city', 64).notNullable();
      table.string('manager_name', 120).notNullable();
      table.string('opened_date', 10).notNullable();
    });
  }

  if (!(await db.schema.hasTable('customers'))) {
    await db.schema.createTable('customers', (table) => {
      table.increments('id').primary();
      table.string('customer_code', 32).notNullable().unique();
      table.string('full_name', 140).notNullable();
      table.string('segment', 32).notNullable().index();
      table
        .integer('branch_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('branches')
        .onDelete('RESTRICT')
        .index();
      table.string('risk_tier', 24).notNullable();
      table.string('kyc_status', 48).notNullable();
      table.string('created_at', 10).notNullable();
    });
  }

  if (!(await db.schema.hasTable('onboarding_applications'))) {
    await db.schema.createTable('onboarding_applications', (table) => {
      table.increments('id').primary();
      table.string('application_code', 32).notNullable().unique();
      table.string('customer_name', 140).notNullable();
      table.string('customer_segment', 32).notNullable().index();
      table
        .integer('branch_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('branches')
        .onDelete('RESTRICT')
        .index();
      table.string('channel', 48).notNullable();
      table.string('status', 32).notNullable().index();
      table.string('rejection_reason', 120).nullable();
      table.string('application_date', 10).notNullable().index();
      table.string('application_month', 7).notNullable().index();
      table.integer('processing_days').notNullable();
      table.decimal('requested_credit_limit', 12, 2).notNullable();
    });
  }

  if (!(await db.schema.hasTable('transactions'))) {
    await db.schema.createTable('transactions', (table) => {
      table.increments('id').primary();
      table.string('transaction_code', 32).notNullable().unique();
      table
        .integer('customer_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('customers')
        .onDelete('RESTRICT')
        .index();
      table
        .integer('branch_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('branches')
        .onDelete('RESTRICT')
        .index();
      table.string('transaction_type', 48).notNullable().index();
      table.string('direction', 16).notNullable();
      table.decimal('amount', 14, 2).notNullable();
      table.string('currency', 8).notNullable().defaultTo('USD');
      table.string('status', 24).notNullable().index();
      table.string('transaction_date', 10).notNullable().index();
      table.string('transaction_month', 7).notNullable().index();
      table.string('merchant_category', 64).notNullable();
    });
  }
}

export async function dropAllTables(db: Knex): Promise<void> {
  await db.schema.dropTableIfExists('transactions');
  await db.schema.dropTableIfExists('onboarding_applications');
  await db.schema.dropTableIfExists('customers');
  await db.schema.dropTableIfExists('branches');
}
