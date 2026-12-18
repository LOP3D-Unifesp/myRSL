-- Old names of charting options, renamed to the ones in the current lists (duplicates dropped).
CREATE FUNCTION pg_temp.renamed(items text[], old_name text, new_name text) RETURNS text[]
LANGUAGE sql AS $$
  SELECT array_agg(value ORDER BY first_at) FROM (
    SELECT value, min(ord) AS first_at
    FROM unnest(array_replace(items, old_name, new_name)) WITH ORDINALITY AS t(value, ord)
    GROUP BY value
  ) d;
$$;

UPDATE public.articles SET setting = pg_temp.renamed(setting, 'Laboratory only', 'Laboratory') WHERE 'Laboratory only' = ANY (setting);
UPDATE public.articles SET setting = pg_temp.renamed(setting, 'home', 'Home use') WHERE 'home' = ANY (setting);
UPDATE public.articles SET setting = pg_temp.renamed(setting, 'Not applicable (No testing performed)', 'Not applicable (no testing)') WHERE 'Not applicable (No testing performed)' = ANY (setting);
UPDATE public.articles SET functional_tests = pg_temp.renamed(functional_tests, 'None / Not applicable', 'None') WHERE 'None / Not applicable' = ANY (functional_tests);
UPDATE public.articles SET feedback_modalities = pg_temp.renamed(feedback_modalities, 'None / Not applicable', 'None') WHERE 'None / Not applicable' = ANY (feedback_modalities);
