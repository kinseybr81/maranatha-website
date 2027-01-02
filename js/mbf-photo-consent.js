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

	// Phone: shows as (785) 555-1234 while typing. It is optional, but must be complete if used.
	const phone = $("phone");
	phone.addEventListener("input", () => {
		let digitsBefore = phone.value.slice(0, phone.selectionStart).replace(/\D/g, "").length;
		let d = phone.value.replace(/\D/g, "");
		if (d.length > 10 && d[0] === "1") { d = d.slice(1); digitsBefore -= 1; }
		d = d.slice(0, 10);
		phone.value = d.length > 6 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
			: d.length > 3 ? `(${d.slice(0, 3)}) ${d.slice(3)}`
			: d ? `(${d}` : "";
		let caret = 0;
		for (let seen = 0; caret < phone.value.length && seen < digitsBefore; caret += 1) {
			if (/\d/.test(phone.value[caret])) seen += 1;
		}
		phone.setSelectionRange(caret, caret);
		phone.setCustomValidity(d && d.length < 10 ? "Enter all 10 digits, including the area code." : "");
	});

	const email = $("email");
	email.addEventListener("input", () => {
		const value = email.value.trim();
		email.setCustomValidity(value && !/^[^\s@,;]+@[^\s@,;]+\.[A-Za-z]{2,}$/.test(value)
			? "Enter a full email address, like name@example.com." : "");
	});

	// "Other relationship" appears only when Other is picked.
	const showOther = () => {
		const isOther = form.querySelector('input[name="relationship"]:checked')?.value === "Other";
		$("other-wrap").hidden = !isOther;
		$("other").required = isOther;
		if (!isOther) $("other").value = "";
	};
	form.querySelectorAll('input[name="relationship"]').forEach((r) => r.addEventListener("change", showOther));
	showOther();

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
