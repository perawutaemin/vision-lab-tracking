-- หัวหน้าโปรเจ็ค is now the group's LEAD membership (not "whoever created it"), and
-- ผู้ดูแลหลัก are only members of groups they were added to. Keep existing groups looking the same:
-- a ผู้ดูแลหลัก who created a group (and was shown as its หัวหน้า) gets a stored LEAD membership.
INSERT INTO "Membership" ("userId", "groupId", "role")
SELECT g."createdById", g."id", 'LEAD'
FROM "Group" g
JOIN "User" u ON u."id" = g."createdById"
WHERE u."role" = 'ADMIN'
  AND NOT EXISTS (SELECT 1 FROM "Membership" m WHERE m."groupId" = g."id" AND m."role" = 'LEAD')
ON CONFLICT ("userId", "groupId") DO UPDATE SET "role" = 'LEAD';
