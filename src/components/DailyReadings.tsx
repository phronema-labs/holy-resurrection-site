import { useState, useEffect } from "react";

interface Verse {
	verse: number;
	text: string;
}

interface Reading {
	title: string;
	fullText: string;
	verses: Verse[] | null;
}

interface LiturgicalDay {
	title: string;
	date: string;
	link: string;
	dailyIcon: string;
	feastDayTitle: string;
	fastDesignation: string;
	feastDayDescription: string;
	readings: Reading[];
	prevDate: string | null;
	nextDate: string | null;
}

interface SynaxarionStory {
	title: string;
	story: string;
}

type Tab = "readings" | "synaxarion";

export default function DailyReadings() {
	const [liturgicalDays, setLiturgicalDays] = useState<LiturgicalDay[]>([]);
	const [synaxarion, setSynaxarion] = useState<SynaxarionStory[]>([]);
	const [selectedReading, setSelectedReading] = useState(0);
	const [selectedSaint, setSelectedSaint] = useState(0);
	const [activeTab, setActiveTab] = useState<Tab>("readings");
	const [loading, setLoading] = useState(true);

	const localToday = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
			d.getDate(),
		).padStart(2, "0")}`;
	};

	const [date, setDate] = useState(localToday);
	const [error, setError] = useState(false);

	const prettyDate = (() => {
		const [year, month, day] = date.split("-").map(Number);
		return new Date(year, month - 1, day).toLocaleDateString("en-US", {
			weekday: "long",
			year: "numeric",
			month: "long",
			day: "numeric",
		});
	})();

	useEffect(() => {
		const fromUrl = new URLSearchParams(window.location.search).get("date");
		if (fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl)) setDate(fromUrl);
	}, []);

	useEffect(() => {
		const url = new URL(window.location.href);
		if (date === localToday()) url.searchParams.delete("date");
		else url.searchParams.set("date", date);
		window.history.replaceState({}, "", url.toString());
	}, [date]);

	useEffect(() => {
		document.title = `${prettyDate} — Daily Readings — Holy Resurrection Antiochian Orthodox Church`;
	}, [prettyDate]);

	useEffect(() => {
		let cancelled = false;
		setLoading(true);
		setError(false);
		setSelectedReading(0);
		setSelectedSaint(0);

		const [year, month, day] = date.split("-").map(Number);

		Promise.all([
			fetch(`/api/daily-readings?date=${date}`)
				.then((r) => {
					if (!r.ok) throw new Error("No reading for this day");
					return r.json();
				})
				.then((data) => {
					if (!cancelled) setLiturgicalDays(Array.isArray(data) ? data : []);
				})
				.catch(() => {
					if (!cancelled) {
						setLiturgicalDays([]);
						setError(true);
					}
				}),
			fetch(`https://orthocal.info/api/greek/gregorian/${year}/${month}/${day}/`)
				.then((r) => r.json())
				.then((data) => {
					if (!cancelled) setSynaxarion(data.stories || []);
				})
				.catch(() => {
					if (!cancelled) setSynaxarion([]);
				}),
		]).finally(() => {
			if (!cancelled) setLoading(false);
		});

		return () => {
			cancelled = true;
		};
	}, [date]);

	if (loading) {
		return (
			<div style={{ textAlign: "center", padding: "3rem 0", color: "var(--brand-primary)" }}>
				Loading readings...
			</div>
		);
	}

	const day = liturgicalDays[0];
	const prevDate = day?.prevDate ?? null;
	const nextDate = day?.nextDate ?? null;

	return (
		<div className="daily-readings-container">
			<p className="daily-readings-date">{prettyDate}</p>

			<div className="daily-readings-nav">
				<button
					type="button"
					className="nav-day-btn"
					disabled={!prevDate}
					onClick={() => prevDate && setDate(prevDate)}
				>
					&larr; Previous Day
				</button>
				<button type="button" className="nav-day-today" onClick={() => setDate(localToday())}>
					Today
				</button>
				<button
					type="button"
					className="nav-day-btn"
					disabled={!nextDate}
					onClick={() => nextDate && setDate(nextDate)}
				>
					Next Day &rarr;
				</button>
			</div>

			{error && !day && (
				<p className="daily-readings-empty">No reading is available for this day.</p>
			)}

			{/* Feast day info */}
			{day && (
				<div className="daily-readings-feast">
					<p className="feast-title">{day.feastDayTitle}</p>
					{day.feastDayDescription && (
						<p className="feast-desc">{day.feastDayDescription}</p>
					)}
					{day.fastDesignation && (
						<p className="fast-info">{day.fastDesignation}</p>
					)}
				</div>
			)}

			{/* Tabs */}
			<div className="daily-readings-tabs">
				<button
					className={`tab-btn ${activeTab === "readings" ? "tab-active" : ""}`}
					onClick={() => setActiveTab("readings")}
				>
					Liturgical Readings
				</button>
				<button
					className={`tab-btn ${activeTab === "synaxarion" ? "tab-active" : ""}`}
					onClick={() => setActiveTab("synaxarion")}
				>
					Synaxarion
				</button>
			</div>

			{/* Readings tab */}
			{activeTab === "readings" && day && (
				<div className="readings-panel">
					<div className="readings-selector">
						{day.readings.map((reading, idx) => (
							<button
								key={idx}
								className={`reading-btn ${selectedReading === idx ? "reading-active" : ""}`}
								onClick={() => setSelectedReading(idx)}
							>
								{reading.title}
							</button>
						))}
					</div>
					<div className="reading-content">
						<h3 className="reading-title">{day.readings[selectedReading]?.title}</h3>
						{day.readings[selectedReading]?.verses ? (
							<div className="reading-text reading-verses">
								{day.readings[selectedReading].verses!.map((v) => (
									<span key={v.verse}>
										<sup className="verse-num">{v.verse}</sup>
										{v.text}{" "}
									</span>
								))}
							</div>
						) : (
							<div
								className="reading-text"
								dangerouslySetInnerHTML={{
									__html: day.readings[selectedReading]?.fullText || "",
								}}
							/>
						)}
					</div>
				</div>
			)}

			{/* Synaxarion tab */}
			{activeTab === "synaxarion" && synaxarion.length > 0 && (
				<div className="synaxarion-panel">
					<div className="readings-selector">
						{synaxarion.map((story, idx) => (
							<button
								key={idx}
								className={`reading-btn ${selectedSaint === idx ? "reading-active" : ""}`}
								onClick={() => setSelectedSaint(idx)}
							>
								{story.title}
							</button>
						))}
					</div>
					<div className="reading-content">
						<h3 className="reading-title">{synaxarion[selectedSaint]?.title}</h3>
						<div
							className="reading-text"
							dangerouslySetInnerHTML={{
								__html: synaxarion[selectedSaint]?.story || "",
							}}
						/>
					</div>
				</div>
			)}

			{/* Attribution */}
			<p className="daily-readings-attribution">
				Daily readings by{" "}
				<a href="https://www.antiochian.org/liturgicday" target="_blank" rel="noreferrer">
					Antiochian Archdiocese
				</a>
				{" | "}
				Saints by{" "}
				<a href="https://orthocal.info/" target="_blank" rel="noreferrer">
					Orthocal.info
				</a>
			</p>
		</div>
	);
}
