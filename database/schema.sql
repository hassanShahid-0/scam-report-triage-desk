--
-- PostgreSQL database dump
--

\restrict KCsS7QRFltmO7iLiYd5NFyjdQIVgSMlqPCbRVVlm9lEGvXlk1evnuledbUn7pnd

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: action_status_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.action_status_enum AS ENUM (
    'PENDING',
    'DONE'
);


--
-- Name: action_type_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.action_type_enum AS ENUM (
    'ACCOUNT_FREEZE_REQUESTED',
    'ESCALATED_TO_POLICE',
    'ESCALATED_TO_BANK',
    'PLATFORM_TAKEDOWN_REQUESTED',
    'VICTIM_CONTACTED',
    'ADVISORY_ISSUED'
);


--
-- Name: audit_action_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.audit_action_enum AS ENUM (
    'CREATE',
    'UPDATE',
    'DELETE'
);


--
-- Name: case_severity_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.case_severity_enum AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
);


--
-- Name: case_status_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.case_status_enum AS ENUM (
    'OPEN',
    'INVESTIGATING',
    'ESCALATED',
    'RESOLVED',
    'CLOSED'
);


--
-- Name: contact_method_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.contact_method_enum AS ENUM (
    'CALL',
    'SMS',
    'WHATSAPP',
    'EMAIL',
    'SOCIAL',
    'WEBSITE',
    'OTHER'
);


--
-- Name: indicator_type_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.indicator_type_enum AS ENUM (
    'PHONE',
    'BANK_ACCOUNT',
    'WALLET',
    'URL',
    'EMAIL',
    'SOCIAL_HANDLE'
);


--
-- Name: report_status_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.report_status_enum AS ENUM (
    'SUBMITTED',
    'UNDER_REVIEW',
    'LINKED',
    'CLOSED',
    'REJECTED'
);


--
-- Name: risk_level_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.risk_level_enum AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH'
);


--
-- Name: user_role_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_role_enum AS ENUM (
    'REPORTER',
    'OFFICER'
);


--
-- Name: audit_logs_append_only(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_logs_append_only() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
      BEGIN
        IF TG_OP = 'UPDATE'
           AND NEW."actorId" IS NULL AND OLD."actorId" IS NOT NULL
           AND NEW."action" = OLD."action" AND NEW."entityType" = OLD."entityType"
           AND NEW."entityId" = OLD."entityId" AND NEW."summary" = OLD."summary"
           AND NEW."changes" IS NOT DISTINCT FROM OLD."changes"
           AND NEW."createdAt" = OLD."createdAt" THEN
          RETURN NEW;
        END IF;
        RAISE EXCEPTION 'audit_logs is append-only (% is not allowed)', TG_OP;
      END;
      $$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    "caseId" uuid NOT NULL,
    type public.action_type_enum NOT NULL,
    status public.action_status_enum DEFAULT 'PENDING'::public.action_status_enum NOT NULL,
    note text NOT NULL,
    "visibleToReporter" boolean DEFAULT false NOT NULL,
    "performedById" uuid NOT NULL,
    "completedAt" timestamp with time zone
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "actorId" uuid,
    "actorRole" character varying(20),
    action public.audit_action_enum NOT NULL,
    "entityType" character varying(40) NOT NULL,
    "entityId" uuid NOT NULL,
    summary text NOT NULL,
    changes jsonb,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: case_ref_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.case_ref_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    "caseNumber" character varying(20) NOT NULL,
    title character varying(150) NOT NULL,
    summary text,
    severity public.case_severity_enum DEFAULT 'MEDIUM'::public.case_severity_enum NOT NULL,
    status public.case_status_enum DEFAULT 'OPEN'::public.case_status_enum NOT NULL,
    "assignedOfficerId" uuid NOT NULL,
    "createdById" uuid NOT NULL
);


--
-- Name: evidence; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evidence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    "reportId" uuid NOT NULL,
    "uploadedById" uuid NOT NULL,
    "originalName" character varying(255) NOT NULL,
    "storedName" character varying(255) NOT NULL,
    url character varying(500),
    "mimeType" character varying(100) NOT NULL,
    "sizeBytes" integer NOT NULL
);


--
-- Name: indicators; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.indicators (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    type public.indicator_type_enum NOT NULL,
    "normalizedValue" character varying(255) NOT NULL,
    "maskedValue" character varying(255) NOT NULL
);


--
-- Name: migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.migrations (
    id integer NOT NULL,
    "timestamp" bigint NOT NULL,
    name character varying NOT NULL
);


--
-- Name: migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.migrations_id_seq OWNED BY public.migrations.id;


--
-- Name: report_indicators; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_indicators (
    "reportId" uuid NOT NULL,
    "indicatorId" uuid NOT NULL
);


--
-- Name: report_ref_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.report_ref_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    "referenceNo" character varying(20) NOT NULL,
    "reporterId" uuid NOT NULL,
    "scamTypeId" uuid NOT NULL,
    title character varying(120) NOT NULL,
    description text NOT NULL,
    "incidentDate" date NOT NULL,
    "contactMethod" public.contact_method_enum NOT NULL,
    "amountLost" numeric(12,2) DEFAULT '0'::numeric NOT NULL,
    status public.report_status_enum DEFAULT 'SUBMITTED'::public.report_status_enum NOT NULL,
    flagged boolean DEFAULT false NOT NULL,
    "matchScore" integer DEFAULT 0 NOT NULL,
    "suggestedCaseId" uuid,
    "caseId" uuid,
    "statusReason" text,
    "officerNotes" text,
    "deletedAt" timestamp with time zone,
    CONSTRAINT "CHK_reports_amount_lost" CHECK (("amountLost" >= (0)::numeric)),
    CONSTRAINT "CHK_reports_match_score" CHECK ((("matchScore" >= 0) AND ("matchScore" <= 100)))
);


--
-- Name: scam_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scam_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    name character varying(80) NOT NULL,
    description text,
    "riskLevel" public.risk_level_enum DEFAULT 'MEDIUM'::public.risk_level_enum NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
    "fullName" character varying(100) NOT NULL,
    email character varying(160) NOT NULL,
    "passwordHash" character varying NOT NULL,
    role public.user_role_enum DEFAULT 'REPORTER'::public.user_role_enum NOT NULL,
    "tokenVersion" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL
);


--
-- Name: migrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations ALTER COLUMN id SET DEFAULT nextval('public.migrations_id_seq'::regclass);


--
-- Name: audit_logs PK_1bb179d048bbc581caa3b013439; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY (id);


--
-- Name: cases PK_264acb3048c240fb89aa34626db; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT "PK_264acb3048c240fb89aa34626db" PRIMARY KEY (id);


--
-- Name: report_indicators PK_6cc927ddd8a6b6d18c4f8c0b71e; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_indicators
    ADD CONSTRAINT "PK_6cc927ddd8a6b6d18c4f8c0b71e" PRIMARY KEY ("reportId", "indicatorId");


--
-- Name: indicators PK_6e24383c110600564187e92042e; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicators
    ADD CONSTRAINT "PK_6e24383c110600564187e92042e" PRIMARY KEY (id);


--
-- Name: actions PK_7bfb822f56be449c0b8adbf83cf; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actions
    ADD CONSTRAINT "PK_7bfb822f56be449c0b8adbf83cf" PRIMARY KEY (id);


--
-- Name: scam_types PK_84b089ef4a2793e9f631edb76c4; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scam_types
    ADD CONSTRAINT "PK_84b089ef4a2793e9f631edb76c4" PRIMARY KEY (id);


--
-- Name: migrations PK_8c82d7f526340ab734260ea46be; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations
    ADD CONSTRAINT "PK_8c82d7f526340ab734260ea46be" PRIMARY KEY (id);


--
-- Name: users PK_a3ffb1c0c8416b9fc6f907b7433; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY (id);


--
-- Name: evidence PK_b864cb5d49854f89917fc0b44b9; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT "PK_b864cb5d49854f89917fc0b44b9" PRIMARY KEY (id);


--
-- Name: reports PK_d9013193989303580053c0b5ef6; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT "PK_d9013193989303580053c0b5ef6" PRIMARY KEY (id);


--
-- Name: indicators UQ_indicators_type_value; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.indicators
    ADD CONSTRAINT "UQ_indicators_type_value" UNIQUE (type, "normalizedValue");


--
-- Name: IDX_4170db452a1b72713977a8211a; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_4170db452a1b72713977a8211a" ON public.report_indicators USING btree ("indicatorId");


--
-- Name: IDX_8203a42c927ee406e0f4767178; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_8203a42c927ee406e0f4767178" ON public.report_indicators USING btree ("reportId");


--
-- Name: IDX_actions_case_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_actions_case_id" ON public.actions USING btree ("caseId");


--
-- Name: IDX_audit_logs_actor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_audit_logs_actor_id" ON public.audit_logs USING btree ("actorId");


--
-- Name: IDX_audit_logs_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_audit_logs_created_at" ON public.audit_logs USING btree ("createdAt");


--
-- Name: IDX_audit_logs_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_audit_logs_entity" ON public.audit_logs USING btree ("entityType", "entityId");


--
-- Name: IDX_cases_severity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_cases_severity" ON public.cases USING btree (severity);


--
-- Name: IDX_cases_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_cases_status" ON public.cases USING btree (status);


--
-- Name: IDX_evidence_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_evidence_report_id" ON public.evidence USING btree ("reportId");


--
-- Name: IDX_indicators_normalized_value; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_indicators_normalized_value" ON public.indicators USING btree ("normalizedValue");


--
-- Name: IDX_reports_case_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_reports_case_id" ON public.reports USING btree ("caseId");


--
-- Name: IDX_reports_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_reports_created_at" ON public.reports USING btree ("createdAt");


--
-- Name: IDX_reports_reporter_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_reports_reporter_id" ON public.reports USING btree ("reporterId");


--
-- Name: IDX_reports_scam_type_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_reports_scam_type_id" ON public.reports USING btree ("scamTypeId");


--
-- Name: IDX_reports_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_reports_status" ON public.reports USING btree (status);


--
-- Name: UQ_cases_case_number; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UQ_cases_case_number" ON public.cases USING btree ("caseNumber");


--
-- Name: UQ_reports_reference_no; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UQ_reports_reference_no" ON public.reports USING btree ("referenceNo");


--
-- Name: UQ_scam_types_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UQ_scam_types_name" ON public.scam_types USING btree (name);


--
-- Name: UQ_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UQ_users_email" ON public.users USING btree (email);


--
-- Name: audit_logs trg_audit_logs_append_only; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_logs_append_only BEFORE DELETE OR UPDATE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.audit_logs_append_only();


--
-- Name: actions FK_10a55e4fa2eb7d7fd0baad0e7ac; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actions
    ADD CONSTRAINT "FK_10a55e4fa2eb7d7fd0baad0e7ac" FOREIGN KEY ("performedById") REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: actions FK_1384688ce94e4402fad74db7dd1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actions
    ADD CONSTRAINT "FK_1384688ce94e4402fad74db7dd1" FOREIGN KEY ("caseId") REFERENCES public.cases(id) ON DELETE RESTRICT;


--
-- Name: audit_logs FK_2dc33f7f3c22e2e7badafca1d12; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT "FK_2dc33f7f3c22e2e7badafca1d12" FOREIGN KEY ("actorId") REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: report_indicators FK_4170db452a1b72713977a8211a5; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_indicators
    ADD CONSTRAINT "FK_4170db452a1b72713977a8211a5" FOREIGN KEY ("indicatorId") REFERENCES public.indicators(id);


--
-- Name: reports FK_4353be8309ce86650def2f8572d; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT "FK_4353be8309ce86650def2f8572d" FOREIGN KEY ("reporterId") REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: cases FK_5983985ad937d07488a0445cf04; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT "FK_5983985ad937d07488a0445cf04" FOREIGN KEY ("createdById") REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: cases FK_5a218071835a066f9262b77212d; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT "FK_5a218071835a066f9262b77212d" FOREIGN KEY ("assignedOfficerId") REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: evidence FK_6d74345ffc9c4a862415fb8b386; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT "FK_6d74345ffc9c4a862415fb8b386" FOREIGN KEY ("reportId") REFERENCES public.reports(id) ON DELETE CASCADE;


--
-- Name: report_indicators FK_8203a42c927ee406e0f47671785; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_indicators
    ADD CONSTRAINT "FK_8203a42c927ee406e0f47671785" FOREIGN KEY ("reportId") REFERENCES public.reports(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: reports FK_c51afc98fddeffa6e08f963d8d4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT "FK_c51afc98fddeffa6e08f963d8d4" FOREIGN KEY ("suggestedCaseId") REFERENCES public.cases(id) ON DELETE SET NULL;


--
-- Name: reports FK_d40a9940d43edfc25300dd70f01; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT "FK_d40a9940d43edfc25300dd70f01" FOREIGN KEY ("scamTypeId") REFERENCES public.scam_types(id) ON DELETE RESTRICT;


--
-- Name: evidence FK_d4e8f68b3d968ae779f99df7b58; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT "FK_d4e8f68b3d968ae779f99df7b58" FOREIGN KEY ("uploadedById") REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: reports FK_e5e37e02fed27b7b0821af71681; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT "FK_e5e37e02fed27b7b0821af71681" FOREIGN KEY ("caseId") REFERENCES public.cases(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict KCsS7QRFltmO7iLiYd5NFyjdQIVgSMlqPCbRVVlm9lEGvXlk1evnuledbUn7pnd

