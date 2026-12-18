-- ZEEMARK supplier-level evidence ledger.
-- Additive, server-only, append-only evidence history; no supplier/product approval.

CREATE TABLE public.supplier_evidence_capture_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code character(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  supplier_id uuid NOT NULL,
  idempotency_key text NOT NULL
    CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 180),
  source_kind text NOT NULL CHECK (source_kind IN (
    'supplier_provided_document',
    'supplier_feed',
    'authorized_supplier_portal',
    'permitted_public_page',
    'manual_staff_entry'
  )),
  source_reference text,
  run_mode text NOT NULL DEFAULT 'dry_run'
    CHECK (run_mode IN ('dry_run', 'read_only')),
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  started_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_evidence_capture_runs_supplier_fk
    FOREIGN KEY (country_code, supplier_id)
    REFERENCES public.suppliers(country_code, id) ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_capture_runs_country_supplier_id_key
    UNIQUE (country_code, supplier_id, id),
  CONSTRAINT supplier_evidence_capture_runs_idempotency_key
    UNIQUE (country_code, supplier_id, idempotency_key),
  CONSTRAINT supplier_evidence_capture_runs_completion_check
    CHECK (
      (status = 'running' AND completed_at IS NULL)
      OR (status IN ('completed', 'failed') AND completed_at IS NOT NULL
          AND completed_at >= started_at)
    )
);

CREATE INDEX supplier_evidence_capture_runs_supplier_created_idx
  ON public.supplier_evidence_capture_runs
    (country_code, supplier_id, started_at DESC);

CREATE TABLE public.supplier_evidence_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code character(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  supplier_id uuid NOT NULL,
  capture_run_id uuid NOT NULL,
  field_key text NOT NULL CHECK (field_key IN (
    'supplier_type',
    'source_marketplace',
    'website_url',
    'contact_email',
    'contact_url',
    'country_of_origin',
    'business_registration',
    'ships_to_lebanon',
    'supports_dropshipping',
    'minimum_order_quantity',
    'estimated_dispatch_days',
    'shipping_methods',
    'payment_terms',
    'return_policy',
    'dispatch_location',
    'delivery_tracking',
    'payment_beneficiary',
    'quality_certifications',
    'image_rights'
  )),
  raw_value jsonb NOT NULL CHECK (raw_value <> 'null'::jsonb),
  normalized_value jsonb,
  source_url text CHECK (source_url IS NULL OR source_url ~* '^https?://[^[:space:]/?#]+'),
  source_reference text CHECK (
    source_reference IS NULL
    OR length(btrim(source_reference)) BETWEEN 1 AND 500
  ),
  evidence_class text NOT NULL
    CHECK (evidence_class IN ('reported', 'observed', 'estimated')),
  observed_at timestamptz NOT NULL DEFAULT now(),
  captured_at timestamptz NOT NULL DEFAULT now(),
  confidence numeric(4,3) NOT NULL DEFAULT 0.500
    CHECK (confidence >= 0 AND confidence <= 1),
  confidence_method text NOT NULL
    CHECK (length(btrim(confidence_method)) BETWEEN 3 AND 400),
  evidence_fingerprint text NOT NULL
    CHECK (length(btrim(evidence_fingerprint)) BETWEEN 1 AND 200),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_evidence_observations_source_check
    CHECK (source_url IS NOT NULL OR source_reference IS NOT NULL),
  CONSTRAINT supplier_evidence_observations_supplier_fk
    FOREIGN KEY (country_code, supplier_id)
    REFERENCES public.suppliers(country_code, id) ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_observations_capture_run_fk
    FOREIGN KEY (country_code, supplier_id, capture_run_id)
    REFERENCES public.supplier_evidence_capture_runs(country_code, supplier_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_observations_country_supplier_id_key
    UNIQUE (country_code, supplier_id, id),
  CONSTRAINT supplier_evidence_observations_idempotency_key
    UNIQUE (country_code, supplier_id, capture_run_id, field_key, evidence_fingerprint)
);

CREATE INDEX supplier_evidence_observations_field_history_idx
  ON public.supplier_evidence_observations
    (country_code, supplier_id, field_key, observed_at DESC);

CREATE INDEX supplier_evidence_observations_capture_run_idx
  ON public.supplier_evidence_observations (capture_run_id, field_key);

CREATE TABLE public.supplier_evidence_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code character(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  supplier_id uuid NOT NULL,
  evidence_observation_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN (
    'accepted_as_verified',
    'kept_as_reported',
    'rejected',
    'needs_clarification'
  )),
  reviewed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  supersedes_review_event_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_evidence_review_events_supplier_fk
    FOREIGN KEY (country_code, supplier_id)
    REFERENCES public.suppliers(country_code, id) ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_review_events_observation_fk
    FOREIGN KEY (country_code, supplier_id, evidence_observation_id)
    REFERENCES public.supplier_evidence_observations(country_code, supplier_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_review_events_country_supplier_id_key
    UNIQUE (country_code, supplier_id, id),
  CONSTRAINT supplier_evidence_review_events_observation_id_key
    UNIQUE (country_code, supplier_id, evidence_observation_id, id),
  CONSTRAINT supplier_evidence_review_events_supersedes_fk
    FOREIGN KEY (
      country_code, supplier_id, evidence_observation_id, supersedes_review_event_id
    )
    REFERENCES public.supplier_evidence_review_events(
      country_code, supplier_id, evidence_observation_id, id
    )
    ON DELETE RESTRICT,
  CONSTRAINT supplier_evidence_review_events_not_self_superseding
    CHECK (supersedes_review_event_id IS NULL OR supersedes_review_event_id <> id)
);

CREATE INDEX supplier_evidence_review_events_observation_idx
  ON public.supplier_evidence_review_events
    (country_code, supplier_id, evidence_observation_id, reviewed_at DESC);

-- Evidence and review history cannot be rewritten or deleted, even by the app role.
CREATE OR REPLACE FUNCTION public.reject_supplier_evidence_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION 'Supplier evidence history is append-only'
    USING ERRCODE = '55000';
END;
$function$;

CREATE TRIGGER supplier_evidence_observations_append_only
  BEFORE UPDATE OR DELETE ON public.supplier_evidence_observations
  FOR EACH ROW EXECUTE FUNCTION public.reject_supplier_evidence_mutation();

CREATE TRIGGER supplier_evidence_review_events_append_only
  BEFORE UPDATE OR DELETE ON public.supplier_evidence_review_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_supplier_evidence_mutation();

-- Estimates are planning-only and can never be promoted to verified evidence.
CREATE OR REPLACE FUNCTION public.guard_supplier_evidence_review_decision()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  IF NEW.decision = 'accepted_as_verified'
     AND EXISTS (
       SELECT 1
       FROM public.supplier_evidence_observations AS observation
       WHERE observation.id = NEW.evidence_observation_id
         AND observation.country_code = NEW.country_code
         AND observation.supplier_id = NEW.supplier_id
         AND observation.evidence_class = 'estimated'
     ) THEN
    RAISE EXCEPTION 'Estimated supplier evidence cannot be accepted as verified'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER supplier_evidence_review_events_estimate_guard
  BEFORE INSERT ON public.supplier_evidence_review_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_supplier_evidence_review_decision();

-- Capture runs may only transition once from running to completed/failed.
-- Their identity, source, mode and idempotency key remain immutable.
CREATE OR REPLACE FUNCTION public.guard_supplier_evidence_capture_run_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'running' OR NEW.completed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Supplier evidence capture runs must start in running state'
        USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Supplier evidence capture runs cannot be deleted'
      USING ERRCODE = '55000';
  END IF;

  IF OLD.status <> 'running'
     OR NEW.status NOT IN ('completed', 'failed')
     OR NEW.completed_at IS NULL
     OR NEW.completed_at < OLD.started_at
     OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.country_code IS DISTINCT FROM OLD.country_code
     OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.source_kind IS DISTINCT FROM OLD.source_kind
     OR NEW.source_reference IS DISTINCT FROM OLD.source_reference
     OR NEW.run_mode IS DISTINCT FROM OLD.run_mode
     OR NEW.started_at IS DISTINCT FROM OLD.started_at
     OR NEW.started_by IS DISTINCT FROM OLD.started_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Invalid supplier evidence capture run update'
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER supplier_evidence_capture_runs_lifecycle_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.supplier_evidence_capture_runs
  FOR EACH ROW EXECUTE FUNCTION public.guard_supplier_evidence_capture_run_update();

ALTER TABLE public.supplier_evidence_capture_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_evidence_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_evidence_review_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.supplier_evidence_capture_runs,
  public.supplier_evidence_observations,
  public.supplier_evidence_review_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT ON public.supplier_evidence_capture_runs TO service_role;
GRANT UPDATE (status, completed_at)
  ON public.supplier_evidence_capture_runs TO service_role;
GRANT SELECT, INSERT ON public.supplier_evidence_observations TO service_role;
GRANT SELECT, INSERT ON public.supplier_evidence_review_events TO service_role;

REVOKE ALL ON FUNCTION public.reject_supplier_evidence_mutation()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_supplier_evidence_capture_run_update()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_supplier_evidence_review_decision()
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.supplier_evidence_capture_runs IS
  'Supplier-level evidence refresh/manual intake runs. Run identity and source are immutable; only terminal status may be set.';
COMMENT ON TABLE public.supplier_evidence_observations IS
  'Append-only field-level supplier evidence with source, timestamps, evidence class, confidence and retry fingerprint.';
COMMENT ON TABLE public.supplier_evidence_review_events IS
  'Append-only human review history for supplier evidence. Accepting evidence does not approve the supplier.';
