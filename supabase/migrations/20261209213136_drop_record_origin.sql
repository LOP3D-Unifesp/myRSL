-- The protocol no longer searches reference lists or citing articles, so every record comes
-- from a database search.

ALTER TABLE public.screening_records
  DROP COLUMN origin,
  DROP COLUMN origin_date;
