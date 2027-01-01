/* =========================================================
   MBF CMS CALENDAR
   Read-only public calendar using the CMS V2 feed
   ========================================================= */

import {
    CMS_V2_PUBLIC_URL,
    churchToday,
    eligiblePublicItems,
    eventTime
} from "./cms-public-feed.js";

const CALENDAR_TIMEZONE = "America/Chicago";

const calendarIds = [
    "cms-calendar-status",
    "cms-calendar-content",
    "cms-calendar-prev",
    "cms-calendar-next",
    "cms-calendar-today",
    "cms-calendar-month",
    "cms-calendar-grid",
    "cms-calendar-day-title",
    "cms-calendar-day-events"
];

function calendarDateParts(key) {
    if (typeof key !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(key)) {
        throw new Error("Invalid calendar date.");
    }

    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    if (date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day) {
        throw new Error("Invalid calendar date.");
    }

    return { year, month, day };
}

function calendarDateKey(year, month, day) {
    return [
        year,
        String(month).padStart(2, "0"),
        String(day).padStart(2, "0")
    ].join("-");
}

function calendarDateFromTimestamp(timestamp) {
    const date = new Date(timestamp);

    if (typeof timestamp !== "string" ||
        !Number.isFinite(date.getTime())) {
        throw new Error("Invalid event timestamp.");
    }

    return churchToday(date);
}

function calendarEventRange(event) {
    if (event.type !== "Event" || !event.eventStart) {
        return null;
    }

    const start = calendarDateFromTimestamp(event.eventStart);

    const end = event.eventEnd
        ? calendarDateFromTimestamp(event.eventEnd)
        : start;

    if (event.eventEnd &&
        Date.parse(event.eventEnd) < Date.parse(event.eventStart)) {
        throw new Error("Event end precedes start.");
    }

    if (end < start) {
        throw new Error("Invalid event date range.");
    }

    return { start, end };
}

function calendarEventsForMonth(items, year, month) {
    const numberOfDays =
        new Date(Date.UTC(year, month, 0)).getUTCDate();

    const eventIndex = new Map();

    const events = items
        .filter(item => item.type === "Event")
        .map(item => ({
            item,
            range: calendarEventRange(item)
        }));

    for (let day = 1; day <= numberOfDays; day++) {
        const key = calendarDateKey(year, month, day);

        const matches = events
            .filter(({ range }) =>
                range !== null &&
                range.start <= key &&
                range.end >= key
            )
            .map(({ item }) => item)
            .sort((a, b) =>
                Number(b.featured) - Number(a.featured) ||
                Date.parse(a.eventStart) - Date.parse(b.eventStart) ||
                a.title.localeCompare(b.title)
            );

        eventIndex.set(key, matches);
    }

    return eventIndex;
}

function calendarDisplayDate(key) {
    const { year, month, day } = calendarDateParts(key);

    return new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC"
    }).format(new Date(Date.UTC(year, month - 1, day)));
}

function calendarEventDateLabel(event) {
    const range = calendarEventRange(event);

    if (!range) return "";

    if (range.start !== range.end) {
        return `${calendarDisplayDate(range.start)} – ` +
               calendarDisplayDate(range.end);
    }

    const startTime = new Intl.DateTimeFormat("en-US", {
        timeZone: CALENDAR_TIMEZONE,
        hour: "numeric",
        minute: "2-digit"
    }).format(new Date(event.eventStart));

    if (!event.eventEnd && startTime === "12:00 AM") {
        return `${calendarDisplayDate(range.start)} · All day`;
    }

    if (!event.eventEnd) {
        return `${calendarDisplayDate(range.start)} · ` +
               `${startTime} Central`;
    }

    const endTime = new Intl.DateTimeFormat("en-US", {
        timeZone: CALENDAR_TIMEZONE,
        hour: "numeric",
        minute: "2-digit"
    }).format(new Date(event.eventEnd));

    return `${calendarDisplayDate(range.start)} · ` +
           `${startTime}–${endTime} Central`;
}

function calendarTextElement(tag, className, value) {
    const element = document.createElement(tag);

    element.className = className;
    element.textContent = value;

    return element;
}

function calendarEventLink(event, className, key) {
    const link = document.createElement("a");
    link.className = className;
    link.href = `events.html#event-${encodeURIComponent(event.id)}`;
    const time = eventTime(event.eventStart);
    const firstDay = calendarEventRange(event).start === key;
    link.textContent = firstDay && time !== "12:00 AM" ? `${time} ${event.title}` : event.title;
    return link;
}

function calendarEventDetails(event) {
    const article = document.createElement("article");
    article.className = "cms-calendar-event";

    const heading = document.createElement("h3");
    heading.className = "cms-calendar-event-title";
    const link = document.createElement("a");
    link.href = `events.html#event-${encodeURIComponent(event.id)}`;
    link.textContent = event.title;
    heading.append(link);
    article.append(heading);

    article.append(
        calendarTextElement(
            "p",
            "cms-calendar-event-date",
            calendarEventDateLabel(event)
        )
    );

    if (event.location) {
        article.append(
            calendarTextElement(
                "p",
                "cms-calendar-event-location",
                `Location: ${event.location}`
            )
        );
    }

    if (event.description) {
        article.append(
            calendarTextElement(
                "p",
                "cms-calendar-event-description",
                event.description
            )
        );
    }

    return article;
}

function renderCmsCalendar(state) {
    const title = document.getElementById("cms-calendar-month");
    const grid = document.getElementById("cms-calendar-grid");
    const dayTitle = document.getElementById("cms-calendar-day-title");
    const dayEvents = document.getElementById("cms-calendar-day-events");

    const { year, month, items, today, selectedKey } = state;

    const indexedEvents =
        calendarEventsForMonth(items, year, month);

    title.textContent = new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC"
    }).format(new Date(Date.UTC(year, month - 1, 1)));

    const firstWeekday =
        new Date(Date.UTC(year, month - 1, 1)).getUTCDay();

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < firstWeekday; i++) {
        const blank = document.createElement("div");

        blank.className = "cms-calendar-blank";
        blank.setAttribute("aria-hidden", "true");

        fragment.append(blank);
    }

    for (const [key, events] of indexedEvents) {
        const day = Number(key.slice(-2));

        // The cell holds a day button plus one link per event (links cannot sit inside a button).
        const cell = document.createElement("div");
        cell.className = "cms-calendar-day";
        if (key === today) cell.classList.add("is-today");
        if (key === selectedKey) cell.classList.add("is-selected");
        if (events.length > 0) cell.classList.add("has-events");

        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "cms-calendar-day-pick";
        pick.setAttribute("aria-label",
            `${calendarDisplayDate(key)}, ${events.length} ` +
            (events.length === 1 ? "event" : "events"));
        pick.setAttribute("aria-pressed", String(key === selectedKey));
        pick.append(calendarTextElement("span", "cms-calendar-day-number", String(day)));
        cell.append(pick);

        if (events.length > 0) {
            cell.append(calendarTextElement("span", "cms-calendar-event-count",
                `${events.length} ` + (events.length === 1 ? "event" : "events")));
            for (const event of events) {
                cell.append(calendarEventLink(event, "cms-calendar-event-chip", key));
            }
        }

        cell.addEventListener("click", (click) => {
            if (click.target.closest("a")) return;
            state.selectedKey = key;
            renderCmsCalendar(state);
        });

        fragment.append(cell);
    }

    grid.replaceChildren(fragment);

    dayTitle.textContent = calendarDisplayDate(selectedKey);

    const selectedEvents = indexedEvents.get(selectedKey) || [];
    const details = document.createDocumentFragment();

    if (selectedEvents.length === 0) {
        details.append(
            calendarTextElement(
                "p",
                "cms-calendar-no-events",
                "No events scheduled for this day."
            )
        );
    } else {
        for (const event of selectedEvents) {
            details.append(calendarEventDetails(event));
        }
    }

    dayEvents.replaceChildren(details);
}

function changeCalendarMonth(state, adjustment) {
    const next = new Date(
        Date.UTC(state.year, state.month - 1 + adjustment, 1)
    );

    const year = next.getUTCFullYear();

    if (year < 1900 || year > 2100) return;

    state.year = year;
    state.month = next.getUTCMonth() + 1;

    state.selectedKey =
        calendarDateKey(state.year, state.month, 1);

    renderCmsCalendar(state);
}

async function initializeCmsCalendar() {
    if (calendarIds.some(id => !document.getElementById(id))) {
        return;
    }

    const status = document.getElementById("cms-calendar-status");
    const content = document.getElementById("cms-calendar-content");

    content.hidden = true;
    status.hidden = false;
    status.textContent = "Loading church calendar...";

    try {
        const response = await fetch(CMS_V2_PUBLIC_URL, {
            method: "GET",
            cache: "no-store",
            credentials: "omit",
            headers: {
                Accept: "application/json"
            }
        });

        if (!response.ok) {
            throw new Error("Calendar feed unavailable.");
        }

        const today = churchToday();
        const items = eligiblePublicItems(
            await response.json(),
            today
        );

        // Validate event ranges before displaying the calendar.
        for (const item of items) {
            if (item.type === "Event") {
                calendarEventRange(item);
            }
        }

        const { year, month } = calendarDateParts(today);

        const state = {
            year,
            month,
            today,
            selectedKey: today,
            items
        };

        renderCmsCalendar(state);

        document.getElementById("cms-calendar-prev")
            .addEventListener("click", () => {
                changeCalendarMonth(state, -1);
            });

        document.getElementById("cms-calendar-next")
            .addEventListener("click", () => {
                changeCalendarMonth(state, 1);
            });

        document.getElementById("cms-calendar-today")
            .addEventListener("click", () => {
                const current = calendarDateParts(
                    churchToday()
                );

                state.today = churchToday();
                state.year = current.year;
                state.month = current.month;
                state.selectedKey = state.today;

                renderCmsCalendar(state);
            });

        content.hidden = false;
        status.hidden = true;

    } catch (error) {
        console.error("MBF calendar load failed:", error);

        content.hidden = true;
        status.hidden = false;

        status.textContent =
            "The church calendar is temporarily unavailable. " +
            "Please check back soon.";
    }
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeCmsCalendar,
        { once: true }
    );
} else {
    void initializeCmsCalendar();
}