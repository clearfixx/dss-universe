-- News editorial: take-down back to moderation (UNPUBLISHED) and soft delete (ARCHIVED).
ALTER TYPE "NewsEditorialAction" ADD VALUE 'UNPUBLISHED';
ALTER TYPE "NewsEditorialAction" ADD VALUE 'ARCHIVED';
