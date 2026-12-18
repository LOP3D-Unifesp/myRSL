-- Share of the charting fields already filled, so the article list can sort by it.
-- Mirrors src/lib/charting-progress.ts: change both together.
ALTER TABLE public.articles
  ADD COLUMN charting_percent smallint GENERATED ALWAYS AS (
    round(100.0 * (
      (coalesce(btrim(doi), '') <> '')::int
      + (coalesce(btrim(title), '') <> '')::int
      + (coalesce(btrim(abstract), '') <> '')::int
      + (coalesce(btrim(study_id), '') <> '')::int
      + (coalesce(btrim(source_database), '') <> '')::int
      + (coalesce(btrim(author), '') <> '')::int
      + (coalesce(btrim(first_author), '') <> '')::int
      + (coalesce(btrim(last_author), '') <> '')::int
      + (coalesce(btrim(universities), '') <> '')::int
      + (coalesce(btrim(country), '') <> '')::int
      + (coalesce(btrim(publication_place), '') <> '')::int
      + (coalesce(btrim(publication_type), '') <> '')::int
      + (coalesce(btrim(study_design), '') <> '')::int
      + (coalesce(btrim(pediatric_level), '') <> '')::int
      + (coalesce(btrim(sample_composition), '') <> '')::int
      + (coalesce(btrim(has_pediatric_participants), '') <> '')::int
      + (coalesce(btrim(age_range), '') <> '')::int
      + (coalesce(btrim(pediatric_approach), '') <> '')::int
      + (coalesce(btrim(sensors_used), '') <> '')::int
      + (coalesce(btrim(prosthesis_name), '') <> '')::int
      + (coalesce(btrim(prosthesis_level), '') <> '')::int
      + (coalesce(btrim(dof), '') <> '')::int
      + (coalesce(btrim(manufacturing_method), '') <> '')::int
      + (coalesce(btrim(growth_accommodation), '') <> '')::int
      + (coalesce(btrim(technical_innovation), '') <> '')::int
      + (coalesce(btrim(technical_challenges), '') <> '')::int
      + (coalesce(btrim(statistical_tests_performed), '') <> '')::int
      + (coalesce(btrim(quantitative_results), '') <> '')::int
      + (coalesce(btrim(usage_outcomes), '') <> '')::int
      + (coalesce(btrim(adverse_events), '') <> '')::int
      + (coalesce(btrim(gaps), '') <> '')::int
      + (coalesce(btrim(primary_research_question), '') <> '')::int
      + (coalesce(cardinality(amputation_cause), 0) > 0)::int
      + (coalesce(cardinality(amputation_level), 0) > 0)::int
      + (coalesce(cardinality(control_strategy), 0) > 0)::int
      + (coalesce(cardinality(sensors), 0) > 0)::int
      + (coalesce(cardinality(feedback_modalities), 0) > 0)::int
      + (coalesce(cardinality(evaluation_type), 0) > 0)::int
      + (coalesce(cardinality(setting), 0) > 0)::int
      + (coalesce(cardinality(functional_tests), 0) > 0)::int
      + (coalesce(cardinality(research_questions), 0) > 0)::int
      + (year IS NOT NULL)::int
      + (sample_size IS NOT NULL)::int
      + (coalesce(statistical_tests_performed, '') = 'Yes' AND coalesce(btrim(statistical_tests_specified), '') <> '')::int
    ) / (43 + (coalesce(statistical_tests_performed, '') = 'Yes')::int))
  ) STORED;
