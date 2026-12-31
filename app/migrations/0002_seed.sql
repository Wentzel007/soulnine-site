-- Shell for the Soul Nine Journey. Films and books are placeholders until Jay uploads them.
-- INSERT OR IGNORE so a later boot does not overwrite prices or text Jay has edited.

INSERT OR IGNORE INTO products (id, slug, name, summary, kind, price_zar_cents, usd_label, status, created_at)
VALUES (
  'prod_journey',
  'soul-nine-journey',
  'The Soul Nine Journey',
  'The in-depth test, your report, the films, the workbook and the Christian path.',
  'bundle',
  19900,
  'about $12',
  'live',
  '2026-12-09T00:00:00.000Z'
);

INSERT OR IGNORE INTO courses (id, slug, title, summary, consent, status, created_at) VALUES
('course_videos', 'journey-videos', 'The Journey films', 'A welcome and a film for your light, plus the other eight under Understand others.', '', 'published', '2026-12-09T00:00:00.000Z'),
('course_workbook', 'workbook', 'The workbook', 'Book 2, to download when it is ready.', '', 'published', '2026-12-09T00:00:00.000Z'),
('course_christian', 'christian-path', 'The Christian path', 'Book 3, and nine films still to come.', 'religious', 'published', '2026-12-09T00:00:00.000Z');

INSERT OR IGNORE INTO product_items (id, product_id, item_type, item_id, link_url, link_label, position) VALUES
('pi_test', 'prod_journey', 'test', 'soulnine-journey', NULL, 'The in-depth test', 0),
('pi_videos', 'prod_journey', 'course', 'course_videos', NULL, NULL, 1),
('pi_workbook', 'prod_journey', 'course', 'course_workbook', NULL, NULL, 2),
('pi_christian', 'prod_journey', 'course', 'course_christian', NULL, NULL, 3),
('pi_book1', 'prod_journey', 'link', 'book1', 'https://www.amazon.com/s?k=Soul+Nine', 'Book 1 on Amazon', 4),
('pi_7keys', 'prod_journey', 'link', '7keys', 'https://drjayweddings.co.za/7keys', '7 Keys', 5);

INSERT OR IGNORE INTO lessons (id, course_id, title, slug, position, status) VALUES
('lesson_test', 'course_videos', 'The in-depth test', 'the-test', 0, 'published'),
('lesson_welcome', 'course_videos', 'Welcome', 'welcome', 1, 'published'),
('lesson_yours', 'course_videos', 'Your film', 'your-film', 2, 'published'),
('lesson_others', 'course_videos', 'Understand others', 'understand-others', 3, 'published'),
('lesson_book2', 'course_workbook', 'Book 2', 'book-2', 0, 'published'),
('lesson_book3', 'course_christian', 'Book 3', 'book-3', 0, 'published'),
('lesson_cfilms', 'course_christian', 'Christian films', 'christian-films', 1, 'published');

INSERT OR IGNORE INTO files (id, r2_key, filename, mime, bytes, visibility, ready, created_at) VALUES
('file_book2', 'private/book2/workbook.pdf', 'Soul-Nine-Book-2.pdf', 'application/pdf', 0, 'private', 0, '2026-12-09T00:00:00.000Z'),
('file_book3', 'private/book3/christian-path.pdf', 'Soul-Nine-Book-3.pdf', 'application/pdf', 0, 'private', 0, '2026-12-09T00:00:00.000Z');

INSERT OR IGNORE INTO blocks (id, lesson_id, position, type, data) VALUES
('b_test_text', 'lesson_test', 0, 'richtext', '{"markdown":"Seventy-two statements, taken slowly. You can stop and come back. The result is a reflection, not a label anyone else can use against you."}'),
('b_test_go', 'lesson_test', 1, 'test', '{"test":"soulnine-journey","label":"Start the in-depth test"}'),
('b_welcome_video', 'lesson_welcome', 0, 'video', '{"youtubeId":"","caption":"Welcome"}'),
('b_welcome_note', 'lesson_welcome', 1, 'callout', '{"tone":"note","text":"Coming soon. The welcome film will appear here once it is uploaded."}'),
('b_yours', 'lesson_yours', 0, 'type_video', '{"test":"soulnine-journey","videos":{"1":"","2":"","3":"","4":"","5":"","6":"","7":"","8":"","9":""},"fallback":""}'),
('b_others', 'lesson_others', 0, 'richtext', '{"markdown":"After your own film, the other eight lights sit here so you can understand people you love.\n\nEmpty films stay marked as coming soon. The rest of the Journey still works."}'),
('b_book2', 'lesson_book2', 0, 'file', '{"fileId":"file_book2","label":"Book 2, the workbook"}'),
('b_book2_note', 'lesson_book2', 1, 'callout', '{"tone":"note","text":"Coming soon. Book 2 will be ready to download once the file is uploaded."}'),
('b_book3', 'lesson_book3', 0, 'file', '{"fileId":"file_book3","label":"Book 3, the Christian path"}'),
('b_book3_note', 'lesson_book3', 1, 'callout', '{"tone":"note","text":"Coming soon. Book 3 will be ready to download once the file is uploaded."}'),
('b_cfilms', 'lesson_cfilms', 0, 'type_video', '{"test":"soulnine-journey","videos":{"1":"","2":"","3":"","4":"","5":"","6":"","7":"","8":"","9":""},"fallback":""}'),
('b_cfilms_note', 'lesson_cfilms', 1, 'callout', '{"tone":"note","text":"Coming soon. The nine Christian films will be added as they are made."}');

INSERT OR IGNORE INTO reward_rules (id, reward_key, enabled, discount_value, gift_slots, validity_days, updated_at) VALUES
('rule_share', 'share_r40', 1, 4000, 1, 30, '2026-12-09T00:00:00.000Z'),
('rule_gift', 'gift_r50', 1, 5000, 5, 30, '2026-12-09T00:00:00.000Z');
