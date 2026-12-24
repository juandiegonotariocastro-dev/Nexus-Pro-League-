-- Avoid per-row re-evaluation of auth identity and the admin helper in card-table RLS.
ALTER POLICY nexus_card_challenge_claims_owner_read ON public.nexus_card_challenge_claims
USING ((profile_id = (SELECT auth.uid())) OR (SELECT private.is_nexus_admin()));

ALTER POLICY nexus_card_credit_ledger_owner_read ON public.nexus_card_credit_ledger
USING ((profile_id = (SELECT auth.uid())) OR (SELECT private.is_nexus_admin()));

ALTER POLICY nexus_card_inventory_auth_read ON public.nexus_card_inventory
USING (
  (owner_profile_id = (SELECT auth.uid()))
  OR (SELECT private.is_nexus_admin())
  OR EXISTS (
    SELECT 1 FROM public.nexus_card_market_listings l
    WHERE l.inventory_id = nexus_card_inventory.id AND l.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.nexus_card_trade_offers t
    WHERE t.offered_inventory_id = nexus_card_inventory.id
      AND t.recipient_profile_id = (SELECT auth.uid())
      AND t.status = 'pending'
  )
  OR EXISTS (
    SELECT 1 FROM public.nexus_card_ownership_history h
    WHERE h.inventory_id = nexus_card_inventory.id
      AND (
        h.previous_owner_id = (SELECT auth.uid())
        OR h.new_owner_id = (SELECT auth.uid())
      )
  )
);

ALTER POLICY nexus_card_market_auth_read ON public.nexus_card_market_listings
USING (
  status = 'active'
  OR seller_profile_id = (SELECT auth.uid())
  OR (SELECT private.is_nexus_admin())
);

ALTER POLICY nexus_card_history_involved_read ON public.nexus_card_ownership_history
USING (
  previous_owner_id = (SELECT auth.uid())
  OR new_owner_id = (SELECT auth.uid())
  OR (SELECT private.is_nexus_admin())
);

ALTER POLICY nexus_card_pack_openings_owner_read ON public.nexus_card_pack_openings
USING ((profile_id = (SELECT auth.uid())) OR (SELECT private.is_nexus_admin()));

ALTER POLICY nexus_card_trade_offers_involved_read ON public.nexus_card_trade_offers
USING (
  proposer_profile_id = (SELECT auth.uid())
  OR recipient_profile_id = (SELECT auth.uid())
  OR (SELECT private.is_nexus_admin())
);

ALTER POLICY nexus_card_transactions_involved_read ON public.nexus_card_transactions
USING (
  buyer_profile_id = (SELECT auth.uid())
  OR seller_profile_id = (SELECT auth.uid())
  OR (SELECT private.is_nexus_admin())
);

ALTER POLICY nexus_card_wallets_owner_read ON public.nexus_card_wallets
USING ((profile_id = (SELECT auth.uid())) OR (SELECT private.is_nexus_admin()));
