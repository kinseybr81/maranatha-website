(() => {
	const $ = (id) => document.getElementById(id);
	const VERSION = "2027-01";
	const form = $("consent-form");
	const unavailable = (title) => {
		if (title) $("unavailable-title").textContent = title;
		$("form-unavailable").hidden = false;
		form.hidden = true;
	};
	if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(MBF_FORMS_URL)) return unavailable();
	form.hidden = false;
	fetch(MBF_FORMS_URL).then((r) => r.json()).then((d) => {
		if (!d.open) unavailable("This Form Is Closed Right Now");
	}).catch(() => {});

	const canvas = $("signature");
	const pen = canvas.getContext("2d");
	let drawing = false, length = 0, last;
	const clear = () => {
		pen.fillStyle = "#fff";
		pen.fillRect(0, 0, canvas.width, canvas.height);
		length = 0;
	};
	const point = (e) => {
		const box = canvas.getBoundingClientRect();
		return [(e.clientX - box.left) * canvas.width / box.width, (e.clientY - box.top) * canvas.height / box.height];
	};
	canvas.addEventListener("pointerdown", (e) => { drawing = true; last = point(e); canvas.setPointerCapture(e.pointerId); });
	canvas.addEventListener("pointermove", (e) => {
		if (!drawing) return;
		const next = point(e);
		pen.strokeStyle = "#05293A";
		pen.lineWidth = 3;
		pen.lineCap = "round";
		pen.beginPath();
		pen.moveTo(...last);
		pen.lineTo(...next);
		pen.stroke();
		length += Math.hypot(next[0] - last[0], next[1] - last[1]);
		last = next;
	});
	["pointerup", "pointercancel"].forEach((n) => canvas.addEventListener(n, () => { drawing = false; }));
	$("clear-signature").addEventListener("click", clear);
	clear();

	const id = crypto.randomUUID();
	const picked = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value || "";
	const fail = (message) => {
		$("form-error").textContent = message;
		$("form-error").hidden = false;
	};
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		$("form-error").hidden = true;
		if (length < 80) return fail("Please sign in the signature box.");
		const data = {
			id, version: VERSION, website: $("website").value,
			children: [1, 2, 3, 4, 5, 6].map((n) => $("child" + n).value.trim()).filter(Boolean),
			relationship: picked("relationship"), consent: picked("consent"),
			electronic: $("electronic").checked, signature: canvas.toDataURL("image/png")
		};
		["parent", "phone", "email", "other", "printed", "contact"].forEach((k) => { data[k] = $(k).value.trim(); });
		$("form-send").disabled = true;
		$("form-send").textContent = "Sending...";
		try {
			const result = await (await fetch(MBF_FORMS_URL, { method: "POST", body: JSON.stringify(data) })).json();
			if (!result.ok) throw new Error(result.error);
			form.hidden = true;
			$("done-text").textContent = result.emailed
				? "Your signed form was received. A copy has been emailed to you."
				: "Your signed form was received. If you would like a copy, contact the church office.";
			$("form-done").hidden = false;
			$("form-done").scrollIntoView({ block: "center" });
		} catch (error) {
			fail(error instanceof TypeError || error instanceof SyntaxError
				? "We could not send your form. Check your connection and try again."
				: error.message);
			$("form-send").disabled = false;
			$("form-send").textContent = "Sign and Send";
		}
	});
})();
