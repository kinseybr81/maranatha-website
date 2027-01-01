/**
 * Public announcements/events directory for MBF staging.
 * Reuses existing homepage feed validation, eligibility, and safe card rendering.
 * This file does not authenticate, publish, or modify CMS data.
 */
import { CMS_V2_PUBLIC_URL, eligiblePublicItems, createCmsCard } from './cms-public-feed.js';

export async function loadCmsEventsPage(doc, fetchFn = fetch, endpoint = CMS_V2_PUBLIC_URL) {
  const ids = [
    'cms-listing-status', 'cms-events-section', 'cms-events-grid', 'cms-events-empty',
    'cms-announcements-section', 'cms-announcements-grid', 'cms-announcements-empty'
  ];
  const [status, eventSection, eventGrid, eventEmpty, announcementSection, announcementGrid, announcementEmpty] =
    ids.map(id => doc.getElementById(id));
  if ([status, eventSection, eventGrid, eventEmpty, announcementSection, announcementGrid, announcementEmpty].some(el => !el)) {
    return { success: false, reason: 'not-on-page' };
  }

  // Clear any previously rendered data, including if a refresh fails later.
  eventSection.hidden = true;
  announcementSection.hidden = true;
  eventEmpty.hidden = true;
  announcementEmpty.hidden = true;
  eventGrid.replaceChildren();
  announcementGrid.replaceChildren();
  status.hidden = false;
  status.textContent = 'Loading announcements and events…';

  try {
    const response = await fetchFn(endpoint, {
      method: 'GET', cache: 'no-store', credentials: 'omit',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('Public CMS feed unavailable');
    const items = eligiblePublicItems(await response.json());
    if (items.length === 0) {
      status.textContent = 'No announcements or upcoming events to display right now.';
      return { success: true, events: 0, announcements: 0 };
    }

    const events = items.filter(item => item.type === 'Event');
    // Ids ending .H were chosen for the homepage only.
    const announcements = items.filter(item => item.type === 'Announcement' && !item.id.endsWith('.H'));
    // Build all nodes before revealing either section.
    const eventCards = doc.createDocumentFragment();
    const announcementCards = doc.createDocumentFragment();
    events.forEach(item => eventCards.append(createCmsCard(doc, item)));
    announcements.forEach(item => announcementCards.append(createCmsCard(doc, item)));

    eventGrid.replaceChildren(eventCards);
    announcementGrid.replaceChildren(announcementCards);
    eventEmpty.hidden = events.length !== 0;
    announcementEmpty.hidden = announcements.length !== 0;
    eventSection.hidden = false;
    announcementSection.hidden = false;
    status.hidden = true;
    // A calendar link ends in #event-<id>: bring that event into view and outline it.
    const hash = doc.defaultView?.location.hash.slice(1);
    const linked = hash ? doc.getElementById(decodeURIComponent(hash)) : null;
    if (linked) {
      linked.classList.add('is-linked');
      linked.scrollIntoView({ block: 'center' });
    }
    return { success: true, events: events.length, announcements: announcements.length };
  } catch {
    eventGrid.replaceChildren();
    announcementGrid.replaceChildren();
    eventSection.hidden = true;
    announcementSection.hidden = true;
    status.textContent = 'Announcements and events are temporarily unavailable. Please check back soon.';
    status.hidden = false;
    return { success: false, reason: 'feed-unavailable' };
  }
}

if (typeof document !== 'undefined') {
  const start = () => { void loadCmsEventsPage(document); };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
