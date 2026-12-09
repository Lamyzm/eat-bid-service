CREATE TABLE "app"."registered_business_eligibility_area" (
	"registered_business_id" bigint,
	"eligibility_area_code_value_id" bigint,
	"set_by_principal_id" bigint NOT NULL,
	"set_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registered_business_eligibility_area_pkey" PRIMARY KEY("registered_business_id","eligibility_area_code_value_id")
);
--> statement-breakpoint
ALTER TABLE "app"."registered_business_eligibility_area" ADD CONSTRAINT "registered_business_eligibility_area_business_fkey" FOREIGN KEY ("registered_business_id") REFERENCES "app"."registered_business"("registered_business_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "app"."registered_business_eligibility_area" ADD CONSTRAINT "registered_business_eligibility_area_set_by_fkey" FOREIGN KEY ("set_by_principal_id") REFERENCES "app"."principal"("principal_id");