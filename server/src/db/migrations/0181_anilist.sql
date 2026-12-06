CREATE TABLE "anilist_book_state" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"book_id" integer NOT NULL,
	"media_id" integer NOT NULL,
	"media_title" varchar(500),
	"media_chapters" integer,
	"media_volumes" integer,
	"sync_enabled" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_synced_status" varchar(20),
	"last_synced_progress" integer,
	"last_synced_progress_volumes" integer,
	"last_synced_rating" real,
	"sync_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anilist_book_state_user_book_uidx" UNIQUE("user_id","book_id")
);
--> statement-breakpoint
CREATE TABLE "anilist_user_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"access_token" varchar(4096) NOT NULL,
	"anilist_username" varchar(100),
	"score_format" varchar(20),
	"enabled" boolean DEFAULT true NOT NULL,
	"auto_sync_on_status_change" boolean DEFAULT true NOT NULL,
	"auto_sync_on_progress_update" boolean DEFAULT true NOT NULL,
	"auto_sync_on_rating_change" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anilist_user_settings_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "anilist_book_state" ADD CONSTRAINT "anilist_book_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anilist_book_state" ADD CONSTRAINT "anilist_book_state_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anilist_user_settings" ADD CONSTRAINT "anilist_user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "anilist_book_state_book_id_idx" ON "anilist_book_state" USING btree ("book_id");--> statement-breakpoint
CREATE INDEX "anilist_book_state_user_media_idx" ON "anilist_book_state" USING btree ("user_id","media_id");