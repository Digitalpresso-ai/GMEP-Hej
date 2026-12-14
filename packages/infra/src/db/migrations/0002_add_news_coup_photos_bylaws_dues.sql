CREATE TYPE "public"."coup_category" AS ENUM('government_support', 'rnd', 'consortium', 'exhibition', 'poc', 'global_expansion', 'joint_ir', 'talent', 'other');--> statement-breakpoint
CREATE TYPE "public"."coup_kind" AS ENUM('opportunity', 'achievement');--> statement-breakpoint
CREATE TYPE "public"."coup_recruit_status" AS ENUM('open', 'formed', 'closed');--> statement-breakpoint
CREATE TYPE "public"."news_kind" AS ENUM('press', 'investment');--> statement-breakpoint
CREATE TABLE "coup_interests" (
	"coup_id" text NOT NULL,
	"member_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "coup_interests_pk" PRIMARY KEY("coup_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "coup_interests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "coup_partners" (
	"coup_id" text NOT NULL,
	"member_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "coup_partners_pk" PRIMARY KEY("coup_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "coup_partners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "coup_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "coup_kind" NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"url" text,
	"category" "coup_category",
	"recruit_status" "coup_recruit_status",
	"partner_wanted" text,
	"program" text,
	"deadline" date,
	"our_role" text,
	"budget" text,
	"result" text,
	"achieved_on" date,
	"external_partners" text,
	"photo_path" text,
	"author_id" text,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "coup_posts_kind_fields" CHECK (("coup_posts"."kind" = 'opportunity' and "coup_posts"."category" is not null and "coup_posts"."recruit_status" is not null and "coup_posts"."partner_wanted" is not null)
        or ("coup_posts"."kind" = 'achievement' and "coup_posts"."result" is not null and "coup_posts"."achieved_on" is not null))
);
--> statement-breakpoint
ALTER TABLE "coup_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "news_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "news_kind" NOT NULL,
	"title" text NOT NULL,
	"source" text NOT NULL,
	"date" date NOT NULL,
	"amount" text,
	"related_members" text,
	"url" text,
	"summary" text,
	"author_id" text,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "news_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "activity_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"path" text NOT NULL,
	"thumbnail_path" text,
	"event_name" text NOT NULL,
	"date" date NOT NULL,
	"caption" text,
	"author_id" text,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "activity_photos_path_unique" UNIQUE("path")
);
--> statement-breakpoint
ALTER TABLE "activity_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bylaws_revisions" (
	"version" integer PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"revision_note" text,
	"revised_at" timestamp with time zone NOT NULL,
	"revised_by" text,
	CONSTRAINT "bylaws_revisions_version_positive" CHECK ("bylaws_revisions"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "bylaws_revisions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "dues_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"member_id" text,
	"paid_at" timestamp with time zone NOT NULL,
	"marked_by" text,
	CONSTRAINT "dues_payments_month_member_unique" UNIQUE("month","member_id"),
	CONSTRAINT "dues_payments_month_format" CHECK ("dues_payments"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "dues_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "dues_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"monthly_amount_won" integer NOT NULL,
	"due_description" text,
	"bank_name" text,
	"account_holder" text,
	"account_number" text,
	"depositor_name_rule" text,
	"notice" text,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by" text,
	CONSTRAINT "dues_settings_single_row" CHECK ("dues_settings"."id" = 'current'),
	CONSTRAINT "dues_settings_amount_non_negative" CHECK ("dues_settings"."monthly_amount_won" >= 0)
);
--> statement-breakpoint
ALTER TABLE "dues_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "coup_interests" ADD CONSTRAINT "coup_interests_coup_id_coup_posts_id_fk" FOREIGN KEY ("coup_id") REFERENCES "public"."coup_posts"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "coup_interests" ADD CONSTRAINT "coup_interests_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "coup_partners" ADD CONSTRAINT "coup_partners_coup_id_coup_posts_id_fk" FOREIGN KEY ("coup_id") REFERENCES "public"."coup_posts"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "coup_partners" ADD CONSTRAINT "coup_partners_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "coup_posts" ADD CONSTRAINT "coup_posts_author_id_members_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "news_posts" ADD CONSTRAINT "news_posts_author_id_members_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "activity_photos" ADD CONSTRAINT "activity_photos_author_id_members_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "bylaws_revisions" ADD CONSTRAINT "bylaws_revisions_revised_by_members_id_fk" FOREIGN KEY ("revised_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dues_payments" ADD CONSTRAINT "dues_payments_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dues_payments" ADD CONSTRAINT "dues_payments_marked_by_members_id_fk" FOREIGN KEY ("marked_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "dues_settings" ADD CONSTRAINT "dues_settings_updated_by_members_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE cascade;