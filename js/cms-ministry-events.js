/**
 * Events for one ministry page (Men's, Women's, AWANA, Youth Group).
 * Reuses the homepage feed checks and event cards. Read-only.
 * An event belongs to a page when its id carries that ministry, e.g. "...~mens".
 */
import { CMS_V2_PUBLIC_URL, eligiblePublicItems, createCmsCard } from './cms-public-feed.js';

export function ministryEvents(items, key) {
  const when = (item) => (item.eventStart ? Date.parse(item.eventStart) : Infinity);
  return items
    .filter((item) => item.type === 'Event' && item.id.split('~').slice(1).includes(key))
    .sort((a, b) => when(a) - when(b));
}

export async function loadMinistryEvents(doc, fetchFn = fetch, endpoint = CMS_V2_PUBLIC_URL) {
  const section = doc.querySelector('[data-ministry]');
  if (!section) return { success: false, reason: 'not-on-page' };
  const status = section.querySelector('.ministry-events-status');
  const grid = section.querySelector('.announcements-events-grid');
  try {
    const response = await fetchFn(endpoint, {
      method: 'GET', cache: 'no-store', credentials: 'omit',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('Public CMS feed unavailable');
    const events = ministryEvents(eligiblePublicItems(await response.json()), section.dataset.ministry);
    grid.replaceChildren(...events.map((item) => createCmsCard(doc, item)));
    status.textContent = events.length ? '' : 'No upcoming events are posted right now. Please check back soon.';
    status.hidden = events.length > 0;
    return { success: true, count: events.length };
  } catch {
    grid.replaceChildren();
    status.textContent = 'Events are temporarily unavailable. Please check back soon.';
    status.hidden = false;
    return { success: false, reason: 'feed-unavailable' };
  }
}

if (typeof document !== 'undefined') void loadMinistryEvents(document);
