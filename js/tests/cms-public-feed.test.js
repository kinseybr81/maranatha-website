import test from 'node:test';
import assert from 'node:assert/strict';
import {
  eligiblePublicItems, churchToday, createCmsCard, loadHomepageCms
} from '../cms-public-feed.js';

const validItem = (overrides = {}) => ({
  id: 'item-1', type: 'Announcement', title: 'Sunday Service',
  description: 'Join us', location: '', imageUrl: '', featured: false,
  eventStart: null, eventEnd: null,
  publishDate: '2026-10-01', expirationDate: null, ...overrides
});
const feed = (items) => ({ success: true, data: { version: 2, generatedAt: '2026-10-23T12:00:00.000Z', items } });

function fakeDom() {
  const makeNode = (tag) => ({
    tag, className: '', textContent: '', children: [], hidden: false,
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; }
  });
  const section = makeNode('section');
  const grid = makeNode('div');
  return {
    section, grid,
    createElement: makeNode, createDocumentFragment: () => makeNode('fragment'),
    getElementById: (id) => id === 'announcements-events' ? section :
      id === 'announcements-events-grid' ? grid : null
  };
}

test('America/Chicago calendar boundaries handle UTC rollover', () => {
  assert.equal(churchToday(new Date('2026-10-23T01:00:00Z')), '2026-10-22');
  assert.equal(churchToday(new Date('2026-12-23T02:00:00Z')), '2026-12-22');
});
test('only active items render and featured items come first', () => {
  const items = eligiblePublicItems(feed([
    validItem(), validItem({ id: 'two', title: 'Featured', featured: true }),
    validItem({ id: 'three', publishDate: '2026-11-01' }),
    validItem({ id: 'four', expirationDate: '2026-10-22' })
  ]), '2026-10-23');
  assert.deepEqual(items.map((i) => i.id), ['two', 'item-1']);
});
test('schema mismatch, invalid item and duplicates fail closed', () => {
  assert.throws(() => eligiblePublicItems({ success: true, data: { version: 1, items: [] } }));
  assert.throws(() => eligiblePublicItems(feed([validItem({ title: '' })])));
  assert.throws(() => eligiblePublicItems(feed([validItem(), validItem()])));
});
test('malicious markup is rendered only as text', () => {
  const doc = fakeDom();
  const card = createCmsCard(doc, validItem({ title: '<script>alert(1)</script>',
    description: '<img src=x onerror=alert(1)>' }));
  const body = card.children[0];
  assert.equal(body.children[1].textContent, '<script>alert(1)</script>');
  assert.equal(body.children[2].textContent, '<img src=x onerror=alert(1)>');
});
test('successful public feed shows homepage section', async () => {
  const doc = fakeDom();
  const result = await loadHomepageCms(doc, async () => ({ ok: true, json: async () => feed([validItem()]) }));
  assert.deepEqual(result, { success: true, count: 1 });
  assert.equal(doc.section.hidden, false);
  assert.equal(doc.grid.children.length, 1);
});
test('empty feed keeps homepage section hidden', async () => {
  const doc = fakeDom();
  const result = await loadHomepageCms(doc, async () => ({ ok: true, json: async () => feed([]) }));
  assert.deepEqual(result, { success: true, count: 0 });
  assert.equal(doc.section.hidden, true);
});
test('stale feed HTTP 503 keeps homepage section hidden', async () => {
  const doc = fakeDom();
  const result = await loadHomepageCms(doc, async () => ({ ok: false, status: 503 }));
  assert.deepEqual(result, { success: false, reason: 'feed-unavailable' });
  assert.equal(doc.section.hidden, true);
});
test('network failures do not display stale content', async () => {
  const doc = fakeDom();
  const result = await loadHomepageCms(doc, async () => { throw new Error('network'); });
  assert.deepEqual(result, { success: false, reason: 'feed-unavailable' });
  assert.deepEqual(doc.grid.children, []);
});
