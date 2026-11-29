import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNASSIGNED_FILTER_ID,
  countTasksByAssignee,
  createOptimisticId,
  filterNotesByCategoryAndSearch,
  filterTasksByAssigneeAndSearch,
  findUrlsInText,
  isOptimisticId,
  mergeBackgroundWithPending,
  normalizeVideoUrl,
  prependOptimisticItem,
  reconcileOptimisticItem,
  removeOptimisticItem,
  sortTasksWithPinned,
  truncateTextWithEllipsis,
} from './workspace-helpers';

test('normalizeVideoUrl converts YouTube, Shorts, and Vimeo URLs to embed format', () => {
  assert.equal(
    normalizeVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'https://www.youtube.com/embed/dQw4w9WgXcQ'
  );
  assert.equal(
    normalizeVideoUrl('https://youtu.be/dQw4w9WgXcQ'),
    'https://www.youtube.com/embed/dQw4w9WgXcQ'
  );
  assert.equal(
    normalizeVideoUrl('https://youtube.com/shorts/abc123XYZ'),
    'https://www.youtube.com/embed/abc123XYZ'
  );
  assert.equal(
    normalizeVideoUrl('https://vimeo.com/12345678'),
    'https://player.vimeo.com/video/12345678'
  );
});

test('findUrlsInText detects completed URLs while typing and all URLs on blur/paste', () => {
  const typingPartial = findUrlsInText('Check https://example.com', true);
  assert.equal(typingPartial.length, 0);

  const typingCompleted = findUrlsInText('Check www.example.com and https://taskmaster.app ', true);
  assert.equal(typingCompleted.length, 2);
  assert.equal(typingCompleted[0].href, 'https://www.example.com');
  assert.equal(typingCompleted[1].href, 'https://taskmaster.app');

  const onBlur = findUrlsInText('Visit https://example.com/docs', false);
  assert.equal(onBlur.length, 1);
  assert.equal(onBlur[0].href, 'https://example.com/docs');
});

test('sortTasksWithPinned always puts pinned tasks first before applying sort option', () => {
  const tasks = [
    { id: '1', isPinned: false, createdAt: '2026-03-01T10:00:00Z', assignedTo: { name: 'Alice' } },
    { id: '2', isPinned: true, createdAt: '2026-01-01T10:00:00Z', assignedTo: { name: 'Zed' } },
    { id: '3', isPinned: false, createdAt: '2026-02-01T10:00:00Z', assignedTo: { name: 'Bob' } },
  ];

  const byDate = sortTasksWithPinned(tasks, 'createdAtDesc');
  assert.deepEqual(
    byDate.map((t) => t.id),
    ['2', '1', '3']
  );

  const byAssignee = sortTasksWithPinned(tasks, 'assigneeNameAsc');
  assert.deepEqual(
    byAssignee.map((t) => t.id),
    ['2', '1', '3']
  );
});

test('filterTasksByAssigneeAndSearch filters immediately by assignee category, unassigned, and search query', () => {
  const tasks = [
    { id: 't1', title: 'Design dashboard', assignedTo: { id: 'a1', name: 'Maya Lin' } },
    { id: 't2', title: 'Write API docs', assignedTo: { id: 'a2', name: 'Alex Chen' } },
    { id: 't3', title: 'Review budget', assignedTo: null },
  ];

  assert.deepEqual(
    filterTasksByAssigneeAndSearch(tasks, '', []).map((t) => t.id),
    ['t1', 't2', 't3']
  );

  assert.deepEqual(
    filterTasksByAssigneeAndSearch(tasks, '', ['a1']).map((t) => t.id),
    ['t1']
  );

  assert.deepEqual(
    filterTasksByAssigneeAndSearch(tasks, '', [UNASSIGNED_FILTER_ID]).map((t) => t.id),
    ['t3']
  );

  assert.deepEqual(
    filterTasksByAssigneeAndSearch(tasks, 'api', ['a2']).map((t) => t.id),
    ['t2']
  );

  assert.deepEqual(
    filterTasksByAssigneeAndSearch(tasks, 'api', ['a1']).map((t) => t.id),
    []
  );
});

test('optimistic list helpers prepend, reconcile, remove, and preserve pending items during background merge', () => {
  const tempA = createOptimisticId('task');
  const tempB = createOptimisticId('task');
  assert.equal(isOptimisticId(tempA), true);
  assert.equal(isOptimisticId('db_1'), false);

  const existing = [{ id: 'db_1', title: 'Existing' }];
  const withA = prependOptimisticItem(existing, { id: tempA, title: 'Task A' });
  const withAB = prependOptimisticItem(withA, { id: tempB, title: 'Task B' });
  assert.deepEqual(withAB.map((x) => x.id), [tempB, tempA, 'db_1']);

  // Background fetch resolves before tempA/tempB finish saving -> preserves pending items
  const merged = mergeBackgroundWithPending(
    [{ id: 'db_1', title: 'Existing' }, { id: 'db_0', title: 'Older' }],
    withAB
  );
  assert.deepEqual(merged.map((x) => x.id), [tempB, tempA, 'db_1', 'db_0']);

  // tempA finishes saving in DB -> replaces only tempA without disturbing tempB
  const reconciled = reconcileOptimisticItem(merged, tempA, { id: 'db_2', title: 'Task A' });
  assert.deepEqual(reconciled.map((x) => x.id), [tempB, 'db_2', 'db_1', 'db_0']);

  // tempB fails -> removes only tempB
  const afterFailure = removeOptimisticItem(reconciled, tempB);
  assert.deepEqual(afterFailure.map((x) => x.id), ['db_2', 'db_1', 'db_0']);
});

test('truncateTextWithEllipsis supports mobile 30-char and desktop 60-char URL lengths', () => {
  const longUrl = 'https://example.com/very/long/path/segment/for/testing/desktop-and-mobile-limits';
  assert.equal(truncateTextWithEllipsis(longUrl, 30), `${longUrl.slice(0, 30)}...`);
  assert.equal(truncateTextWithEllipsis(longUrl, 60), `${longUrl.slice(0, 60)}...`);
  assert.equal(truncateTextWithEllipsis('https://short.dev', 30), 'https://short.dev');
});

test('countTasksByAssignee counts total tasks per assignee across all statuses', () => {
  const counts = countTasksByAssignee([
    { assignedTo: { id: 'a1' } },
    { assignedTo: { id: 'a1' } },
    { assignedTo: { id: 'a2' } },
    { assignedTo: null },
  ]);
  assert.deepEqual(counts, { a1: 2, a2: 1 });
});

test('filterNotesByCategoryAndSearch filters by all, uncategorized, category id, and search term', () => {
  const notes = [
    { id: 'n1', title: 'Sprint retro', description: 'Team feedback', categoryId: 'c1' },
    { id: 'n2', title: 'Random thought', description: 'Quick reminder', categoryId: 'uncategorized' },
    { id: 'n3', title: 'Legacy note', description: 'No category field' },
  ];

  assert.deepEqual(filterNotesByCategoryAndSearch(notes, 'all', '').map((n) => n.id), ['n1', 'n2', 'n3']);
  assert.deepEqual(filterNotesByCategoryAndSearch(notes, 'c1', '').map((n) => n.id), ['n1']);
  assert.deepEqual(filterNotesByCategoryAndSearch(notes, 'uncategorized', '').map((n) => n.id), ['n2', 'n3']);
  assert.deepEqual(filterNotesByCategoryAndSearch(notes, 'uncategorized', 'reminder').map((n) => n.id), ['n2']);
});
