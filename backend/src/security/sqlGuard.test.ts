import { describe, expect, it } from 'vitest';
import { validateAndSanitizeSql } from './sqlGuard.js';
import { UnsafeSqlError } from '../utils/errors.js';

describe('validateAndSanitizeSql', () => {
  it('permits valid read-only SELECT queries against allowlisted tables and appends LIMIT', () => {
    const result = validateAndSanitizeSql(
      'SELECT b.branch_name, COUNT(oa.id) AS total FROM onboarding_applications oa INNER JOIN branches b ON oa.branch_id = b.id GROUP BY b.branch_name',
      150
    );

    expect(result.safeSql).toContain('LIMIT 150');
    expect(result.tablesUsed).toEqual(expect.arrayContaining(['onboarding_applications', 'branches']));
    expect(result.appliedLimit).toBe(150);
  });

  it('clamps excessive LIMIT clauses to the configured maxRows bound', () => {
    const result = validateAndSanitizeSql('SELECT id, full_name FROM customers LIMIT 9999', 100);
    expect(result.safeSql).toMatch(/LIMIT 100$/);
    expect(result.appliedLimit).toBe(100);
  });

  it('preserves smaller LIMIT values', () => {
    const result = validateAndSanitizeSql('SELECT id, full_name FROM customers LIMIT 5', 100);
    expect(result.safeSql).toMatch(/LIMIT 5$/);
    expect(result.appliedLimit).toBe(5);
  });

  it('supports parameterized Knex placeholders without appending duplicate LIMIT', () => {
    const result = validateAndSanitizeSql(
      'SELECT id, full_name FROM customers WHERE segment = ? LIMIT ?',
      100
    );
    expect(result.safeSql).toBe('SELECT id, full_name FROM customers WHERE segment = ? LIMIT ?');
    expect(result.tablesUsed).toEqual(['customers']);
  });

  it.each([
    ['DROP TABLE', 'DROP TABLE customers'],
    ['DELETE statement', 'DELETE FROM transactions WHERE id = 1'],
    ['UPDATE statement', "UPDATE customers SET risk_tier = 'Low'"],
    ['INSERT statement', "INSERT INTO branches (branch_code) VALUES ('X')"],
    ['PRAGMA inspection', 'PRAGMA table_info(customers)'],
    ['multi-statement injection', 'SELECT * FROM customers; DROP TABLE customers'],
    ['SQL line comment', 'SELECT * FROM customers -- bypass'],
    ['SQL block comment', 'SELECT /* comment */ * FROM customers'],
    ['system table access', 'SELECT name FROM sqlite_master WHERE type = \'table\''],
    ['unauthorized table', 'SELECT * FROM secret_admin_users'],
    ['unauthorized column', 'SELECT c.password_hash FROM customers c']
  ])('blocks unsafe SQL (%s)', (_label, sql) => {
    expect(() => validateAndSanitizeSql(sql, 200)).toThrow(UnsafeSqlError);
  });
});
