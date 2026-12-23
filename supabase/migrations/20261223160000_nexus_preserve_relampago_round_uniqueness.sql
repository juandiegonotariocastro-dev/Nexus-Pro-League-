-- Keep the legacy uniqueness guarantee for Relámpago rounds (which intentionally have no season_id),
-- while allowing official league round numbers to repeat across their independent seasons.
CREATE UNIQUE INDEX IF NOT EXISTS competition_rounds_legacy_round_uidx
  ON public.competition_rounds(competition_id,round_number)
  WHERE season_id IS NULL;
