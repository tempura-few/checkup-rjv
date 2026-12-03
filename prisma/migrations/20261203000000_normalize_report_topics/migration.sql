BEGIN;

ALTER TABLE "ResultTopic" RENAME TO "topic_result";
ALTER TABLE "topic_result" RENAME CONSTRAINT "ResultTopic_pkey" TO "topic_result_pkey";
ALTER INDEX "ResultTopic_name_key" RENAME TO "topic_result_name_key";
ALTER SEQUENCE "ResultTopic_id_seq" RENAME TO "topic_result_id_seq";

CREATE TABLE "item" (
    "id" SERIAL NOT NULL,
    "identity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" "ItemSource" NOT NULL,
    "code" TEXT NOT NULL,
    "ser" INTEGER,
    CONSTRAINT "item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "item_identity_key" ON "item"("identity");

CREATE TABLE "topic_result_item" (
    "topic_result_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "topic_result_item_pkey" PRIMARY KEY ("topic_result_id", "item_id"),
    CONSTRAINT "topic_result_item_topic_result_id_fkey" FOREIGN KEY ("topic_result_id") REFERENCES "topic_result"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "topic_result_item_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "topic_result_item_item_id_idx" ON "topic_result_item"("item_id");

CREATE TABLE "preo_template" (
    "preo_id" INTEGER NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "preo_template_pkey" PRIMARY KEY ("preo_id", "topic_id"),
    CONSTRAINT "preo_template_preo_id_fkey" FOREIGN KEY ("preo_id") REFERENCES "PreoMap"("preoTxn") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "preo_template_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topic_result"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "preo_template_topic_id_idx" ON "preo_template"("topic_id");

CREATE TEMP TABLE "legacy_topic_item" ON COMMIT DROP AS
SELECT *, "source"::TEXT || ':' || btrim("code") || ':' || COALESCE("ser"::TEXT, '') AS "identity"
FROM "TopicItem";

-- Keep the earliest item ID and display name when the same MIS item appears in several topics.
INSERT INTO "item" ("id", "identity", "name", "source", "code", "ser")
SELECT DISTINCT ON ("identity") "id", "identity", "name", "source", btrim("code"), "ser"
FROM "legacy_topic_item"
ORDER BY "identity", "id";

SELECT setval(pg_get_serial_sequence('item', 'id'), COALESCE(MAX("id"), 1), MAX("id") IS NOT NULL)
FROM "item";

INSERT INTO "topic_result_item" ("topic_result_id", "item_id", "sort")
SELECT DISTINCT ON (old."topicId", item."id") old."topicId", item."id", old."sort"
FROM "legacy_topic_item" old
JOIN "item" item ON item."identity" = old."identity"
ORDER BY old."topicId", item."id", old."sort", old."id";

INSERT INTO "preo_template" ("preo_id", "topic_id", "sort")
SELECT map."preoTxn", link."topicId", link."sort"
FROM "PreoMap" map
JOIN "TemplateTopic" link ON link."templateId" = map."templateId";

ALTER TABLE "PreoMap" DROP COLUMN "templateId";
DROP TABLE "TemplateTopic";
DROP TABLE "ReportTemplate";
DROP TABLE "TopicItem";

COMMIT;
