CREATE TABLE "core"."code_value_tile" (
	"layout" varchar(64),
	"code_value_id" bigint,
	"tile_row" smallint NOT NULL,
	"tile_column" smallint NOT NULL,
	CONSTRAINT "code_value_tile_pkey" PRIMARY KEY("layout","code_value_id"),
	CONSTRAINT "code_value_tile_layout_position_key" UNIQUE("layout","tile_row","tile_column"),
	CONSTRAINT "code_value_tile_position_range" CHECK ("tile_row" between 0 and 15 and "tile_column" between 0 and 15),
	CONSTRAINT "code_value_tile_layout_shape" CHECK ("layout" ~ '^eligibility-(sido|sigungu:[0-9]{2}000)$')
);
--> statement-breakpoint
ALTER TABLE "core"."code_value_tile" ADD CONSTRAINT "code_value_tile_code_value_fkey" FOREIGN KEY ("code_value_id") REFERENCES "core"."code_value"("code_value_id");