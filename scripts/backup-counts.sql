-- Exact row count of every table the app keeps (used by the backup workflows to prove a restore).
select table_schema || '.' || table_name as table_name,
       (xpath('/row/c/text()',
              query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint as row_count
from information_schema.tables
where table_schema in ('public', 'private') and table_type = 'BASE TABLE'
order by 1;
