-- Moves every serial/identity sequence past the current maximum of its column.
-- Needed after a restore, since the backend allocates IDs with nextId() and never
-- advances the sequences.
DO $$
DECLARE
  owned record;
BEGIN
  FOR owned IN
    SELECT seq.oid::regclass AS sequence_name, tbl.oid::regclass AS table_name, col.attname AS column_name
    FROM pg_class seq
    JOIN pg_depend dep ON dep.classid = 'pg_class'::regclass AND dep.objid = seq.oid
      AND dep.refclassid = 'pg_class'::regclass AND dep.deptype IN ('a', 'i')
    JOIN pg_class tbl ON tbl.oid = dep.refobjid
    JOIN pg_attribute col ON col.attrelid = tbl.oid AND col.attnum = dep.refobjsubid
    WHERE seq.relkind = 'S'
  LOOP
    EXECUTE format('SELECT setval(%L, COALESCE((SELECT max(%I) FROM %s), 0) + 1, false)',
      owned.sequence_name, owned.column_name, owned.table_name);
  END LOOP;
END $$;
