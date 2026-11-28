(() => {
	// Generic accessible tab groups (Quickstart & MCP Toolsets)
	const initTabGroup = (container) => {
		const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
		const filenameEl = container.querySelector("[data-tab-filename]");

		const activate = (tab) => {
			const targetId = tab.getAttribute("aria-controls");
			for (const item of tabs) {
				const isSelected = item === tab;
				item.classList.toggle("is-active", isSelected);
				item.setAttribute("aria-selected", String(isSelected));
				item.setAttribute("tabindex", isSelected ? "0" : "-1");

				const panelId = item.getAttribute("aria-controls");
				const panel = panelId ? document.getElementById(panelId) : null;
				if (panel) {
					panel.hidden = !isSelected;
				}
			}

			if (filenameEl && tab.dataset.filename) {
				filenameEl.textContent = tab.dataset.filename;
			}

			const activePanel = targetId ? document.getElementById(targetId) : null;
			const copyBtn = container.querySelector("[data-copy-active]");
			if (copyBtn && activePanel) {
				const codeEl = activePanel.querySelector("code");
				copyBtn.dataset.copyText = codeEl ? codeEl.textContent || "" : "";
			}
		};

		for (const tab of tabs) {
			tab.addEventListener("click", () => activate(tab));
			tab.addEventListener("keydown", (event) => {
				const idx = tabs.indexOf(tab);
				if (event.key === "ArrowRight") {
					event.preventDefault();
					const next = tabs[(idx + 1) % tabs.length];
					next.focus();
					activate(next);
				} else if (event.key === "ArrowLeft") {
					event.preventDefault();
					const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
					prev.focus();
					activate(prev);
				}
			});
		}

		const initial =
			tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0];
		if (initial) {
			activate(initial);
		}
	};

	for (const group of document.querySelectorAll("[data-tabs]")) {
		initTabGroup(group);
	}

	// Copy buttons
	const copyText = async (text) => {
		if (navigator.clipboard && window.isSecureContext) {
			await navigator.clipboard.writeText(text);
			return;
		}
		const textarea = document.createElement("textarea");
		textarea.value = text;
		textarea.setAttribute("readonly", "");
		textarea.style.position = "fixed";
		textarea.style.opacity = "0";
		document.body.appendChild(textarea);
		textarea.select();
		document.execCommand("copy");
		textarea.remove();
	};

	for (const btn of document.querySelectorAll("[data-copy-btn]")) {
		btn.addEventListener("click", async () => {
			let text = btn.dataset.copyText || "";
			if (!text && btn.dataset.copyTarget) {
				const target = document.getElementById(btn.dataset.copyTarget);
				text = target ? target.textContent || "" : "";
			}
			if (!text) return;

			const original = btn.textContent;
			try {
				await copyText(text.trim());
				btn.textContent = "Copied";
				btn.classList.add("is-copied");
				window.setTimeout(() => {
					btn.textContent = original;
					btn.classList.remove("is-copied");
				}, 1600);
			} catch {
				btn.textContent = "Failed";
				window.setTimeout(() => {
					btn.textContent = original;
				}, 1600);
			}
		});
	}

	// Mobile sidebar drawer
	const menuToggle = document.getElementById("menu-toggle");
	const sidebar = document.getElementById("sidebar");
	const backdrop = document.getElementById("sidebar-backdrop");

	const setDrawer = (open) => {
		if (!sidebar || !backdrop || !menuToggle) return;
		sidebar.classList.toggle("is-open", open);
		backdrop.classList.toggle("is-open", open);
		menuToggle.setAttribute("aria-expanded", String(open));
	};

	if (menuToggle && sidebar && backdrop) {
		menuToggle.addEventListener("click", () => {
			setDrawer(!sidebar.classList.contains("is-open"));
		});
		backdrop.addEventListener("click", () => setDrawer(false));
		window.addEventListener("keydown", (event) => {
			if (event.key === "Escape") setDrawer(false);
		});
		for (const link of sidebar.querySelectorAll(".sidebar-link")) {
			link.addEventListener("click", () => setDrawer(false));
		}
	}

	// Scroll spy for sidebar + top navbar
	const sidebarLinks = Array.from(document.querySelectorAll(".sidebar-link"));
	const topbarLinks = Array.from(document.querySelectorAll(".topbar-link"));
	const sections = sidebarLinks
		.map((link) => {
			const href = link.getAttribute("href");
			if (!href?.startsWith("#")) return null;
			return document.getElementById(href.slice(1));
		})
		.filter(Boolean);

	const topbarSectionMap = {
		overview: "overview",
		quickstart: "overview",
		clients: "overview",
		tools: "tools",
		http: "http",
		docker: "http",
		env: "http",
		security: "security",
		migration: "security",
	};

	const setActiveSection = (id) => {
		for (const link of sidebarLinks) {
			const isMatch = link.getAttribute("href") === `#${id}`;
			link.classList.toggle("is-active", isMatch);
			if (isMatch) {
				link.setAttribute("aria-current", "true");
			} else {
				link.removeAttribute("aria-current");
			}
		}

		const topTarget = topbarSectionMap[id] || "overview";
		for (const link of topbarLinks) {
			link.classList.toggle(
				"is-active",
				link.getAttribute("href") === `#${topTarget}`,
			);
		}
	};

	if ("IntersectionObserver" in window && sections.length > 0) {
		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((entry) => entry.isIntersecting)
					.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
				if (visible.length > 0) {
					setActiveSection(visible[0].target.id);
				}
			},
			{
				rootMargin: "-80px 0px -60% 0px",
				threshold: 0,
			},
		);

		for (const section of sections) {
			observer.observe(section);
		}
	}

	// Floating zach.dev statue badge dismiss
	const statueBadge = document.getElementById("zach-footer-logo");
	const dismissBtn = document.getElementById("zach-footer-dismiss");
	const storageKey = "zach-statue-dismissed";

	if (statueBadge && dismissBtn) {
		try {
			if (window.sessionStorage.getItem(storageKey) === "1") {
				statueBadge.hidden = true;
			}
		} catch {
			// Ignore storage restrictions
		}

		dismissBtn.addEventListener("click", () => {
			statueBadge.hidden = true;
			try {
				window.sessionStorage.setItem(storageKey, "1");
			} catch {
				// Ignore storage restrictions
			}
		});
	}
})();
