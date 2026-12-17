import type { APIRoute } from "astro";

const ANTIOCHIAN_BASE = "https://www.antiochian.org";
const CLIENT_ID = import.meta.env.ANTIOCHIAN_CLIENT_ID || "antiochian_api";
const CLIENT_SECRET =
	import.meta.env.ANTIOCHIAN_CLIENT_SECRET || "TAxhx@9tH(l^MgQ9FWE8}T@NWUT9U)";

let tokenCache: { token: string; expires: number } | null = null;
let datesCache: { map: Map<string, number>; dates: string[]; fetched: number } | null = null;

async function getToken(): Promise<string> {
	if (tokenCache && tokenCache.expires > Date.now() + 60_000) return tokenCache.token;

	const res = await fetch(`${ANTIOCHIAN_BASE}/connect/token`, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			client_id: CLIENT_ID,
			client_secret: CLIENT_SECRET,
			grant_type: "client_credentials",
		}),
	});
	if (!res.ok) throw new Error("Failed to authenticate with Antiochian API");

	const data = await res.json();
	tokenCache = {
		token: data.access_token,
		expires: Date.now() + (data.expires_in || 3600) * 1000,
	};
	return tokenCache.token;
}

async function authedGet(path: string) {
	const token = await getToken();
	const res = await fetch(`${ANTIOCHIAN_BASE}${path}`, {
		headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
	});
	if (!res.ok) throw new Error(`Antiochian API ${path} returned ${res.status}`);
	return res.json();
}

async function getDates() {
	if (datesCache && Date.now() - datesCache.fetched < 12 * 3600 * 1000) {
		return datesCache;
	}

	const rows: { year: number; month: number; day: number; itemId: number }[] =
		await authedGet("/api/antiochian/LiturgicalDays/CalendarDates");

	const map = new Map<string, number>();
	for (const row of rows) {
		const key = `${row.year}-${String(row.month).padStart(2, "0")}-${String(row.day).padStart(2, "0")}`;
		map.set(key, row.itemId);
	}
	const dates = Array.from(map.keys()).sort();

	datesCache = { map, dates, fetched: Date.now() };
	return datesCache;
}

export const GET: APIRoute = async ({ url }) => {
	try {
		const { map, dates } = await getDates();

		const requested = url.searchParams.get("date") || "";
		const date = /^\d{4}-\d{2}-\d{2}$/.test(requested)
			? requested
			: new Date().toISOString().slice(0, 10);

		const itemId = map.get(date);
		if (!itemId) {
			return new Response(JSON.stringify({ error: `No liturgical day for ${date}` }), {
				status: 404,
				headers: { "Content-Type": "application/json" },
			});
		}

		const result = await authedGet(`/api/antiochian/LiturgicalDay/${itemId}`);
		const day = result.liturgicalDay;

		const readings = [];
		for (let i = 1; i <= 10; i++) {
			const title = day[`reading${i}Title`];
			const fullText = day[`reading${i}FullText`];
			if (title && fullText) {
				const verses = await fetchVerses(title);
				readings.push({
					title: decodeEntities(title),
					fullText: decodeEntities(fullText),
					verses,
				});
			} else {
				break;
			}
		}

		const index = dates.indexOf(date);

		const item = {
			title: decodeEntities(day.calendarDateLong || date),
			date,
			link: `${ANTIOCHIAN_BASE}/liturgicday`,
			dailyIcon: day.dailyIcon || "",
			feastDayTitle: decodeEntities(day.feastDayTitle || ""),
			fastDesignation: decodeEntities(day.fastDesignation || ""),
			feastDayDescription: decodeEntities(day.feastDayDescription || ""),
			readings,
			prevDate: index > 0 ? dates[index - 1] : null,
			nextDate: index >= 0 && index < dates.length - 1 ? dates[index + 1] : null,
			firstDate: dates[0] ?? null,
			lastDate: dates[dates.length - 1] ?? null,
		};

		return new Response(JSON.stringify([item]), {
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "public, max-age=3600",
			},
		});
	} catch (error: any) {
		return new Response(JSON.stringify({ error: error.message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};

// Map liturgical book names to bible-api.com format
function normalizeBibleRef(title: string): string | null {
	// Title is like "ACTS OF THE APOSTLES 12:1-11" or "JOHN 8:31-42" or "1 CORINTHIANS 3:1-5"
	const bookMap: Record<string, string> = {
		"GENESIS": "genesis",
		"EXODUS": "exodus",
		"LEVITICUS": "leviticus",
		"NUMBERS": "numbers",
		"DEUTERONOMY": "deuteronomy",
		"JOSHUA": "joshua",
		"JUDGES": "judges",
		"RUTH": "ruth",
		"1 SAMUEL": "1 samuel",
		"2 SAMUEL": "2 samuel",
		"1 KINGS": "1 kings",
		"2 KINGS": "2 kings",
		"1 CHRONICLES": "1 chronicles",
		"2 CHRONICLES": "2 chronicles",
		"EZRA": "ezra",
		"NEHEMIAH": "nehemiah",
		"JOB": "job",
		"PSALMS": "psalms",
		"PSALM": "psalms",
		"PROVERBS": "proverbs",
		"ECCLESIASTES": "ecclesiastes",
		"SONG OF SOLOMON": "song of solomon",
		"ISAIAH": "isaiah",
		"JEREMIAH": "jeremiah",
		"LAMENTATIONS": "lamentations",
		"EZEKIEL": "ezekiel",
		"DANIEL": "daniel",
		"HOSEA": "hosea",
		"JOEL": "joel",
		"AMOS": "amos",
		"OBADIAH": "obadiah",
		"JONAH": "jonah",
		"MICAH": "micah",
		"NAHUM": "nahum",
		"HABAKKUK": "habakkuk",
		"ZEPHANIAH": "zephaniah",
		"HAGGAI": "haggai",
		"ZECHARIAH": "zechariah",
		"MALACHI": "malachi",
		"MATTHEW": "matthew",
		"MARK": "mark",
		"LUKE": "luke",
		"JOHN": "john",
		"ACTS OF THE APOSTLES": "acts",
		"ACTS": "acts",
		"ROMANS": "romans",
		"1 CORINTHIANS": "1 corinthians",
		"2 CORINTHIANS": "2 corinthians",
		"GALATIANS": "galatians",
		"EPHESIANS": "ephesians",
		"PHILIPPIANS": "philippians",
		"COLOSSIANS": "colossians",
		"1 THESSALONIANS": "1 thessalonians",
		"2 THESSALONIANS": "2 thessalonians",
		"1 TIMOTHY": "1 timothy",
		"2 TIMOTHY": "2 timothy",
		"TITUS": "titus",
		"PHILEMON": "philemon",
		"HEBREWS": "hebrews",
		"JAMES": "james",
		"1 PETER": "1 peter",
		"2 PETER": "2 peter",
		"1 JOHN": "1 john",
		"2 JOHN": "2 john",
		"3 JOHN": "3 john",
		"JUDE": "jude",
		"REVELATION": "revelation",
	};

	// Extract book name and verse reference (e.g., "ACTS OF THE APOSTLES 12:1-11")
	const match = title.match(/^(.+?)\s+(\d+:\d+(?:-\d+)?)$/);
	if (!match) return null;

	const bookName = match[1].trim();
	const verseRef = match[2];
	const mapped = bookMap[bookName];
	if (!mapped) return null;

	return `${mapped}+${verseRef}`;
}

async function fetchVerses(title: string): Promise<{ verse: number; text: string }[] | null> {
	try {
		const ref = normalizeBibleRef(title);
		if (!ref) return null;

		const res = await fetch(`https://bible-api.com/${ref}?translation=kjv`);
		if (!res.ok) return null;

		const data = await res.json();
		if (!data.verses || !Array.isArray(data.verses)) return null;

		return data.verses.map((v: any) => ({
			verse: v.verse,
			text: v.text.replace(/\n/g, " ").trim(),
		}));
	} catch {
		return null;
	}
}

function decodeEntities(str: string): string {
	return str
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&#x27;/g, "'")
		.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
