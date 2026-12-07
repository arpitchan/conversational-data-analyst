import pkg from 'node-sql-parser';
import { ALLOWED_TABLES, ALLOWED_COLUMNS_BY_TABLE, type AllowedTableName } from '../db/schema.js';
import { UnsafeSqlError } from '../utils/errors.js';

const { Parser } = pkg;
const sqlParser = new Parser();

const ALLOWED_TABLE_SET = new Set<string>(ALLOWED_TABLES);

const FORBIDDEN_KEYWORD_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'INSERT', regex: /\bINSERT\b/i },
  { label: 'UPDATE', regex: /\bUPDATE\b/i },
  { label: 'DELETE', regex: /\bDELETE\b/i },
  { label: 'DROP', regex: /\bDROP\b/i },
  { label: 'ALTER', regex: /\bALTER\b/i },
  { label: 'CREATE', regex: /\bCREATE\b/i },
  { label: 'TRUNCATE', regex: /\bTRUNCATE\b/i },
  { label: 'REPLACE', regex: /\bREPLACE\b/i },
  { label: 'MERGE', regex: /\bMERGE\b/i },
  { label: 'PRAGMA', regex: /\bPRAGMA\b/i },
  { label: 'ATTACH', regex: /\bATTACH\b/i },
  { label: 'DETACH', regex: /\bDETACH\b/i },
  { label: 'VACUUM', regex: /\bVACUUM\b/i },
  { label: 'REINDEX', regex: /\bREINDEX\b/i },
  { label: 'GRANT', regex: /\bGRANT\b/i },
  { label: 'REVOKE', regex: /\bREVOKE\b/i },
  { label: 'COPY', regex: /\bCOPY\b/i },
  { label: 'EXECUTE', regex: /\bEXEC(?:UTE)?\b/i },
  { label: 'CALL', regex: /\bCALL\b/i },
  { label: 'INTO OUTFILE', regex: /\bINTO\s+(?:OUTFILE|DUMPFILE)\b/i },
  { label: 'LOAD_FILE', regex: /\bLOAD_FILE\b/i },
  { label: 'PG_SLEEP', regex: /\bPG_SLEEP\b/i },
  { label: 'SQLITE_MASTER', regex: /\bSQLITE_(?:MASTER|SCHEMA|TEMP_MASTER)\b/i },
  { label: 'INFORMATION_SCHEMA', regex: /\bINFORMATION_SCHEMA\b/i },
  { label: 'PG_CATALOG', regex: /\bPG_CATALOG\b/i }
];

export interface SqlGuardResult {
  safeSql: string;
  tablesUsed: AllowedTableName[];
  appliedLimit: number;
}

/**
 * Validates that an AI-generated or constructed SQL query is strictly read-only,
 * single-statement SELECT targeting only allowlisted banking tables & columns,
 * and enforces a bounded LIMIT.
 */
export function validateAndSanitizeSql(rawSql: string, maxRows = 200): SqlGuardResult {
  const trimmed = rawSql.trim();
  if (!trimmed) {
    throw new UnsafeSqlError('Generated SQL query is empty.');
  }

  // Strip a single trailing semicolon if present, then forbid any remaining semicolons (multi-statement)
  const withoutTrailingSemi = trimmed.endsWith(';') ? trimmed.slice(0, -1).trim() : trimmed;
  if (withoutTrailingSemi.includes(';')) {
    throw new UnsafeSqlError('Multi-statement SQL queries are not permitted.');
  }

  // Disallow SQL comments that can be used to obfuscate payloads
  if (withoutTrailingSemi.includes('--') || withoutTrailingSemi.includes('/*') || withoutTrailingSemi.includes('*/')) {
    throw new UnsafeSqlError('SQL comments are not permitted in analytical queries.');
  }

  // Must start with SELECT or WITH (read-only CTE)
  if (!/^(SELECT|WITH)\b/i.test(withoutTrailingSemi)) {
    throw new UnsafeSqlError('Only read-only SELECT queries are permitted.');
  }

  // Check forbidden keywords outside string literals
  const withoutStringLiterals = withoutTrailingSemi.replace(/'(?:''|[^'])*'/g, "''");
  for (const rule of FORBIDDEN_KEYWORD_PATTERNS) {
    if (rule.regex.test(withoutStringLiterals)) {
      throw new UnsafeSqlError(`Disallowed SQL operation or system reference detected: ${rule.label}.`);
    }
  }

  // Convert Knex `?` placeholders to PostgreSQL `$1`, `$2`, ... for AST parsing only
  let placeholderIdx = 0;
  const sqlForAst = withoutTrailingSemi.replace(/\?/g, () => {
    placeholderIdx += 1;
    return `$${placeholderIdx}`;
  });

  // Parse AST using node-sql-parser to verify structure, single SELECT statement, and table/column allowlists
  const parseOptions = { database: 'PostgreSQL' } as const;
  let ast: unknown;
  let tableList: string[];
  let columnList: string[];

  try {
    ast = sqlParser.astify(sqlForAst, parseOptions);
    tableList = sqlParser.tableList(sqlForAst, parseOptions);
    columnList = sqlParser.columnList(sqlForAst, parseOptions);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unable to parse SQL syntax.';
    throw new UnsafeSqlError('SQL failed syntax and safety validation.', [detail]);
  }

  const statements = Array.isArray(ast) ? ast : [ast];
  if (statements.length !== 1) {
    throw new UnsafeSqlError('Only a single SQL SELECT statement is permitted.');
  }

  const primaryStmt = statements[0] as {
    type?: string;
    with?: Array<{ name?: { value?: string } }>;
    from?: Array<{ table?: string; as?: string | null }>;
  };

  if (!primaryStmt || primaryStmt.type !== 'select') {
    throw new UnsafeSqlError('Only read-only SELECT statements are permitted.');
  }

  // Collect CTE names (if WITH ... AS is used) so they aren't rejected as unknown tables
  const cteNames = new Set<string>();
  if (Array.isArray(primaryStmt.with)) {
    for (const cte of primaryStmt.with) {
      const cteName = cte?.name?.value?.toLowerCase();
      if (cteName) {
        cteNames.add(cteName);
      }
    }
  }

  // Validate every referenced table in tableList (format: "select::null::table_name")
  const tablesUsedSet = new Set<AllowedTableName>();
  for (const entry of tableList) {
    const parts = entry.split('::');
    const action = (parts[0] ?? '').toLowerCase();
    const schemaName = (parts[1] ?? '').toLowerCase();
    const tableName = (parts[2] ?? '').toLowerCase();

    if (action !== 'select') {
      throw new UnsafeSqlError(`Disallowed SQL table operation: ${action}.`);
    }

    if (schemaName && schemaName !== 'null') {
      throw new UnsafeSqlError(`Explicit schema references (${schemaName}) are not permitted.`);
    }

    if (!tableName || cteNames.has(tableName)) {
      continue;
    }

    if (!ALLOWED_TABLE_SET.has(tableName)) {
      throw new UnsafeSqlError(`Access to table "${tableName}" is not permitted.`, [
        `Allowed tables: ${ALLOWED_TABLES.join(', ')}`
      ]);
    }
    tablesUsedSet.add(tableName as AllowedTableName);
  }

  if (tablesUsedSet.size === 0) {
    throw new UnsafeSqlError('Query must reference at least one authorized banking table.');
  }

  // Map table aliases to real table names so qualified columns can be checked against allowlists
  const aliasToTable = new Map<string, AllowedTableName>();
  if (Array.isArray(primaryStmt.from)) {
    for (const fromItem of primaryStmt.from) {
      const rawTable = fromItem.table?.toLowerCase();
      if (rawTable && ALLOWED_TABLE_SET.has(rawTable)) {
        const tableName = rawTable as AllowedTableName;
        aliasToTable.set(tableName, tableName);
        if (fromItem.as) {
          aliasToTable.set(fromItem.as.toLowerCase(), tableName);
        }
      }
    }
  }

  // Validate explicitly table-qualified columns (format: "select::table_or_alias::column_name")
  for (const entry of columnList) {
    const parts = entry.split('::');
    const tableRef = (parts[1] ?? '').toLowerCase();
    const colName = (parts[2] ?? '').toLowerCase();

    if (!colName || colName === '(.*)' || colName === '*') {
      continue;
    }

    if (tableRef && tableRef !== 'null') {
      const resolvedTable = aliasToTable.get(tableRef);
      if (resolvedTable) {
        const allowedCols = ALLOWED_COLUMNS_BY_TABLE[resolvedTable];
        if (!allowedCols.has(colName)) {
          throw new UnsafeSqlError(
            `Column "${colName}" is not an allowed column on table "${resolvedTable}".`
          );
        }
      }
    }
  }

  // Enforce row LIMIT (clamp existing LIMIT if > maxRows, or append LIMIT maxRows)
  const boundedMax = Math.max(1, Math.min(maxRows, 1000));
  let safeSql = withoutTrailingSemi;
  let appliedLimit = boundedMax;

  const limitMatch = /\bLIMIT\s+(\d+|\?|\$\d+)\s*(?:OFFSET\s+(?:\d+|\?|\$\d+))?\s*$/i.exec(safeSql);
  if (limitMatch && limitMatch[1]) {
    const rawLimitToken = limitMatch[1];
    if (/^\d+$/.test(rawLimitToken)) {
      const requestedLimit = Number.parseInt(rawLimitToken, 10);
      if (requestedLimit > boundedMax) {
        safeSql = safeSql.replace(
          /\bLIMIT\s+\d+(\s*(?:OFFSET\s+\d+)?)\s*$/i,
          `LIMIT ${boundedMax}$1`
        );
        appliedLimit = boundedMax;
      } else {
        appliedLimit = requestedLimit;
      }
    }
  } else {
    safeSql = `${safeSql} LIMIT ${boundedMax}`;
  }

  return {
    safeSql,
    tablesUsed: Array.from(tablesUsedSet),
    appliedLimit
  };
}
