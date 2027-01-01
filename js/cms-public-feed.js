/**
 * MBF CMS V2 — Public homepage announcements/events display.
 * Read-only: no tokens, no admin endpoints, no publishing.
 * Designed for staging testing before any live website deployment.
 */

export const CMS_V2_PUBLIC_URL =
  'https://maranatha-cms-publisher-mbf-test.mbftopeka.workers.dev/api/content';
const CHURCH_TIMEZONE = 'America/Chicago';
const MAX_ITEMS = 500;

function validDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const actual = new Date(Date.UTC(y, m - 1, d));
  return actual.getUTCFullYear() === y && actual.getUTCMonth() === m - 1 && actual.getUTCDate() === d;
}

export function churchToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CHURCH_TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function isPublicItem(item, today) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 100) return false;
  if (!['Announcement', 'Event'].includes(item.type)) return false;
  if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 250) return false;
  if (typeof item.description !== 'string' || item.description.length > 10000) return false;
  if (typeof item.location !== 'string' || item.location.length > 10000) return false;
  if (typeof item.featured !== 'boolean') return false;
  if (!validDateKey(item.publishDate)) return false;
  if (item.expirationDate !== null && !validDateKey(item.expirationDate)) return false;
  if (item.publishDate > today) return false;
  if (item.expirationDate !== null && item.expirationDate < today) return false;
  if (item.type === 'Event') {
    if (item.eventStart !== null && (typeof item.eventStart !== 'string' || !Number.isFinite(Date.parse(item.eventStart)))) return false;
  }
  return true;
}

export function eligiblePublicItems(feed, today = churchToday()) {
  if (!feed || typeof feed !== 'object' || feed.success !== true ||
      !feed.data || feed.data.version !== 2 || !Array.isArray(feed.data.items) ||
      feed.data.items.length > MAX_ITEMS) {
    throw new Error('Invalid public CMS V2 response.');
  }
  const seen = new Set();
  const items = [];
  for (const item of feed.data.items) {
    // Fail the entire feed closed if the backend contract is malformed.
    if (!isPublicItem(item, today) && !(
      item && typeof item === 'object' && validDateKey(item.publishDate) &&
      (item.publishDate > today || (item.expirationDate !== null &&
      validDateKey(item.expirationDate) && item.expirationDate < today))
    )) {
      throw new Error('Invalid public CMS V2 item.');
    }
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) {
      throw new Error('Duplicate or invalid CMS item identifier.');
    }
    seen.add(item.id);
    if (isPublicItem(item, today)) items.push(item);
  }
  // The Worker returns featured-first ordering; preserve order within each group.
  return items.sort((a, b) => Number(b.featured) - Number(a.featured));
}

export function eventTime(value) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: CHURCH_TIMEZONE, hour: 'numeric', minute: '2-digit'
  }).format(new Date(value));
}

function eventLabel(item) {
  if (item.type === 'Event' && item.eventStart) {
    const day = (value) => new Intl.DateTimeFormat('en-US', {
      timeZone: CHURCH_TIMEZONE, weekday: 'short', year: 'numeric', month: 'long', day: 'numeric'
    }).format(new Date(value));
    const first = day(item.eventStart);
    const last = item.eventEnd ? day(item.eventEnd) : first;
    if (first !== last) return `${first} – ${last}`;
    const start = eventTime(item.eventStart);
    if (!item.eventEnd) return start === '12:00 AM' ? first : `${first} · ${start}`;
    return `${first} · ${start}–${eventTime(item.eventEnd)}`;
  }
  return item.type === 'Announcement' ? 'Announcement' : 'Event';
}

export function createCmsCard(doc, item) {
  // Only use textContent. Do not interpolate untrusted CMS content as HTML.
  const article = doc.createElement('article');
  article.className = 'announcement-card';
  if (item.type === 'Event') article.id = `event-${item.id}`;

  const body = doc.createElement('div');
  body.className = 'announcement-card-content';

  const type = doc.createElement('p');
  type.className = 'announcement-card-type';
  type.textContent = item.type;

  const heading = doc.createElement('h3');
  heading.textContent = item.title;

  const description = doc.createElement('p');
  description.className = 'announcement-card-description';
  description.textContent = item.description;

  const date = doc.createElement('p');
  date.className = 'announcement-card-date';
  date.textContent = eventLabel(item) + (item.location ? ` — ${item.location}` : '');

  // MBF: only show real date or location details.
  // Photo (if any) sits beside the text; long text scrolls inside the card.
  const row = doc.createElement('div');
  row.className = 'announcement-card-row';
  if (typeof item.imageUrl === 'string' && item.imageUrl.startsWith('https://')) {
    const image = doc.createElement('img');
    image.className = 'announcement-card-thumb';
    image.alt = '';
    image.loading = 'lazy';
    image.onerror = () => image.remove();
    image.src = item.imageUrl;
    row.append(image);
  }
  description.tabIndex = 0;
  row.append(description);
  body.append(type, heading, row);
  if (item.type !== 'Event' || !item.eventStart) date.textContent = (item.location || '').trim();
  else date.textContent = eventLabel(item) + (item.location ? ` — ${item.location}` : '');
  if (date.textContent) body.append(date);
  article.append(body);
  return article;
}

export async function loadHomepageCms(doc, fetchFn = fetch, endpoint = CMS_V2_PUBLIC_URL) {
  const section = doc.getElementById('announcements-events');
  const grid = doc.getElementById('announcements-events-grid');
  if (!section || !grid) return { success: false, reason: 'not-on-page' };

  // Fail closed if API unavailable/stale: hide stale or unverified announcements.
  section.hidden = true;
  grid.replaceChildren();
  try {
    const response = await fetchFn(endpoint, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('CMS public feed unavailable.');
    // Homepage shows announcements chosen for it (ids ending .P are page-only).
    const items = eligiblePublicItems(await response.json())
      .filter((item) => item.type === 'Announcement' && !item.id.endsWith('.P'));
    if (items.length === 0) return { success: true, count: 0 };

    const fragment = doc.createDocumentFragment();
    for (const item of items) fragment.append(createCmsCard(doc, item));
    grid.replaceChildren(fragment);
    section.hidden = false;
    return { success: true, count: items.length };
  } catch {
    grid.replaceChildren();
    section.hidden = true;
    return { success: false, reason: 'feed-unavailable' };
  }
}

if (typeof document !== 'undefined') {
  const start = () => { void loadHomepageCms(document); };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
