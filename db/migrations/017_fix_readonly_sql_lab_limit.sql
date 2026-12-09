CREATE OR REPLACE FUNCTION exec_readonly_sql(query_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  cleaned TEXT;
  stripped TEXT;
  wrapped_sql TEXT;
  rows_json JSONB := '[]'::jsonb;
  total_count INT := 0;
  is_truncated BOOLEAN := false;
  cols JSONB := '[]'::jsonb;
BEGIN
  IF query_text IS NULL OR length(trim(query_text)) = 0 THEN
    RAISE EXCEPTION 'Query cannot be empty.';
  END IF;

  cleaned := trim(query_text);
  cleaned := regexp_replace(cleaned, '(\s*(--[^\n\r]*))+$', '');
  cleaned := regexp_replace(cleaned, ';+\s*$', '');

  -- Strip SQL line & block comments before safety checks
  stripped := regexp_replace(cleaned, '/\*[\s\S]*?\*/', ' ', 'g');
  stripped := regexp_replace(stripped, '--[^\n\r]*', ' ', 'g');
  stripped := trim(stripped);

  IF position(';' IN stripped) > 0 THEN
    RAISE EXCEPTION 'Only a single SELECT or WITH statement is allowed.';
  END IF;

  IF stripped !~* '^(select|with)\y' THEN
    RAISE EXCEPTION 'Read-only sandbox: query must start with SELECT or WITH.';
  END IF;

  IF stripped ~* '\y(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|call|do|execute|set|vacuum|analyze|refresh|cluster|reindex|lock|merge|comment)\y' THEN
    RAISE EXCEPTION 'Forbidden SQL keyword detected in read-only SQL Lab.';
  END IF;

  IF stripped ~* '\y(users|user_sessions|pg_authid|pg_shadow|pg_roles|pg_user|information_schema\.role_table_grants)\y' THEN
    RAISE EXCEPTION 'Access denied: authentication and internal security tables cannot be queried in SQL Lab.';
  END IF;

  SET LOCAL statement_timeout = '4000ms';

  wrapped_sql := format(
    E'SELECT COALESCE(jsonb_agg(row_to_json(t)), ''[]''::jsonb) FROM (SELECT * FROM (\n%s\n) AS _hawthorne_q LIMIT 201) AS t',
    cleaned
  );

  EXECUTE wrapped_sql INTO rows_json;

  total_count := jsonb_array_length(rows_json);
  IF total_count > 200 THEN
    is_truncated := true;
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO rows_json
    FROM (
      SELECT elem
      FROM jsonb_array_elements(rows_json) WITH ORDINALITY AS arr(elem, ord)
      WHERE ord <= 200
    ) sub;
  END IF;

  IF jsonb_array_length(rows_json) > 0 THEN
    SELECT COALESCE(jsonb_agg(k), '[]'::jsonb)
    INTO cols
    FROM jsonb_object_keys(rows_json->0) AS k;
  END IF;

  RETURN jsonb_build_object(
    'columns', cols,
    'rows', rows_json,
    'row_count', jsonb_array_length(rows_json),
    'truncated', is_truncated
  );
END;
$$;
