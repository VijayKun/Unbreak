"use client";
import { useState, useEffect } from "react";
export default function Library({ details = false }) {
	const [mode, setMode] = useState(null);
	const [count, setCount] = useState(0);
	useEffect(() => {
		fetch("/api/state")
			.then((r) => r.json())
			.then(({ scenario }) => {
				setTimeout(
					() => {
						setMode(scenario);
						if (scenario === "exception") throw Error("fixture render error");
					},
					scenario === "delay" ? 650 : 0,
				);
			});
	}, []);
	if (!mode) return <p>Loading collection…</p>;
	return (
		<main className={mode}>
			<time>{Date.now()}</time>
			<nav>
				<a href={mode === "link" ? "/gone" : "/details"}>Collection</a> ·{" "}
				<a href="/">Home</a>
			</nav>
			<h1>{details ? "Collection" : "Reading room"}</h1>
			<p>{mode === "copy" ? "New arrivals" : "Editor picks"}</p>
			<form onSubmit={(e) => e.preventDefault()}>
				<label>
					Email
					<input type="email" required />
				</label>
			</form>
			{mode !== "removed" && (
				<button type="button" onClick={() => setCount(count + 1)}>
					Save article
				</button>
			)}
			<output>{count} saved</output>
		</main>
	);
}
