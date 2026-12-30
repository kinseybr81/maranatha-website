import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCmsEventsPage } from '../cms-events-page.js';

function fakeDom() {
  const nodes = new Map();
  const makeNode = (tag) => ({
    tag, hidden: false, textContent: '', className: '', children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; }
  });
  for (const id of [
    'cms-listing-status', 'cms-events-section', 'cms-events-grid', 'cms-events-empty',
    'cms-announcements-section', 'cms-announcements-grid', 'cms-announcements-empty'
  ]) nodes.set(id, makeNode('div'));
  return {
    getElementById: id => nodes.get(id),
    createElement: makeNode,
    createDocumentFragment: () => makeNode('fragment'),
    nodes
  };
}
const item = (id, type = 'Announcement', extra = {}) => ({
  id, type, title: `Item ${id}`, description: 'Test', location: '', imageUrl: '',
  featured: false, eventStart: null, eventEnd: null,
  publishDate: '2026-10-01', expirationDate: null, ...extra
});
const envelope = items => ({ success: true, data: { version: 2, generatedAt: '2026-10-23T12:00:00Z', items } });
const ok = items => async () => ({ ok: true, json: async () => envelope(items) });

test('renders events and announcements in separate grids', async () => {
  const doc = fakeDom();
  const result = await loadCmsEventsPage(doc, ok([item('a'), item('e', 'Event')]));
  assert.deepEqual(result, { success: true, events: 1, announcements: 1 });
  assert.equal(doc.nodes.get('cms-events-section').hidden, false);
  assert.equal(doc.nodes.get('cms-announcements-section').hidden, false);
  assert.equal(doc.nodes.get('cms-events-grid').children[0].children.length, 1);
  assert.equal(doc.nodes.get('cms-announcements-grid').children[0].children.length, 1);
  assert.equal(doc.nodes.get('cms-listing-status').hidden, true);
});

test('one published announcement displays and empty events message appears', async () => {
  const doc = fakeDom();
  const result = await loadCmsEventsPage(doc, ok([item('published')]));
  assert.equal(result.announcements, 1);
  assert.equal(result.events, 0);
  assert.equal(doc.nodes.get('cms-events-empty').hidden, false);
});

test('empty feed reports no content without displaying grids', async () => {
  const doc = fakeDom();
  const result = await loadCmsEventsPage(doc, ok([]));
  assert.deepEqual(result, { success: true, events: 0, announcements: 0 });
  assert.equal(doc.nodes.get('cms-events-section').hidden, true);
  assert.match(doc.nodes.get('cms-listing-status').textContent, /No announcements/);
});

test('stale feed 503 displays availability message and no stale cards', async () => {
  const doc = fakeDom();
  await loadCmsEventsPage(doc, ok([item('published')]));
  const result = await loadCmsEventsPage(doc, async () => ({ ok: false, status: 503 }));
  assert.deepEqual(result, { success: false, reason: 'feed-unavailable' });
  assert.equal(doc.nodes.get('cms-events-section').hidden, true);
  assert.equal(doc.nodes.get('cms-announcements-section').hidden, true);
  assert.deepEqual(doc.nodes.get('cms-announcements-grid').children, []);
  assert.match(doc.nodes.get('cms-listing-status').textContent, /temporarily unavailable/);
});

test('malformed payload is not rendered', async () => {
  const doc = fakeDom();
  const result = await loadCmsEventsPage(doc, async () => ({ ok: true,
    json: async () => envelope([item('bad', 'Private')]) }));
  assert.deepEqual(result, { success: false, reason: 'feed-unavailable' });
  assert.equal(doc.nodes.get('cms-announcements-section').hidden, true);
});

test('malicious markup is rendered as text using existing safe card renderer', async () => {
  const doc = fakeDom();
  await loadCmsEventsPage(doc, ok([item('a', 'Announcement', { title: '<img src=x onerror=alert(1)>' })]));
  const fragment = doc.nodes.get('cms-announcements-grid').children[0];
  const card = fragment.children[0];
  assert.equal(card.children[0].children[1].textContent, '<img src=x onerror=alert(1)>');
});

test('network failure clears content and reports unavailable', async () => {
  const doc = fakeDom();
  const result = await loadCmsEventsPage(doc, async () => { throw new Error('offline'); });
  assert.deepEqual(result, { success: false, reason: 'feed-unavailable' });
  assert.equal(doc.nodes.get('cms-listing-status').hidden, false);
});

test('missing page elements results in no fetch', async () => {
  const doc = fakeDom();
  doc.nodes.delete('cms-events-grid');
  const result = await loadCmsEventsPage(doc, async () => { throw new Error('should not fetch'); });
  assert.deepEqual(result, { success: false, reason: 'not-on-page' });
});
