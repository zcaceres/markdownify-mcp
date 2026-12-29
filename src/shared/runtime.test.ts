import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	isBlockedHostname,
	isPrivateOrReservedIp,
	normalizeHostname,
} from "./ip.js";
import { isWithinDirectory } from "./local-access.js";
import {
	expandHome,
	realpathOrAncestor,
	resolveMarkitdownPath,
	resolveRepomixPath,
} from "./runtime.js";

describe("expandHome", () => {
	test("expands ~/path, ~\\path, and lone ~ to home directory (D17)", () => {
		expect(expandHome("~/documents")).toBe(
			path.join(os.homedir(), "documents"),
		);
		expect(expandHome("~\\documents")).toBe(
			path.join(os.homedir(), "documents"),
		);
		expect(expandHome("~")).toBe(os.homedir());
		expect(expandHome("/usr/local")).toBe("/usr/local");
		expect(expandHome("/usr/~/local")).toBe("/usr/~/local");
	});
});

describe("ip & hostname SSRF helpers (I1)", () => {
	test("classifies private/reserved and public IPs accurately", () => {
		expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
		expect(isPrivateOrReservedIp("::ffff:7f00:1")).toBe(true);
		expect(isPrivateOrReservedIp("fe80::1%eth0")).toBe(true);
		expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
		expect(isPrivateOrReservedIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(
			false,
		);
	});

	test("normalizes hostnames and blocks localhost/local/internal domains", () => {
		expect(normalizeHostname("[::1]")).toBe("::1");
		expect(normalizeHostname("LOCALHOST.")).toBe("localhost");
		for (const host of [
			"",
			"localhost",
			"sub.localhost",
			"printer.local",
			"metadata.google.internal",
			"host.docker.internal",
		]) {
			expect(isBlockedHostname(host)).toBe(true);
		}
		expect(isBlockedHostname("example.com")).toBe(false);
	});
});

describe("realpathOrAncestor & isWithinDirectory (I2)", () => {
	test("resolves dangling symlinks to their real target ancestor and blocks sibling prefix escapes", () => {
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mdfy-runtime-"));
		try {
			const allowed = path.join(tmp, "allowed");
			const sibling = path.join(tmp, "allowed-evil");
			const outside = path.join(tmp, "outside");
			fs.mkdirSync(allowed);
			fs.mkdirSync(sibling);
			fs.mkdirSync(outside);

			const allowedReal = realpathOrAncestor(allowed);
			const siblingFile = path.join(sibling, "secret.txt");
			fs.writeFileSync(siblingFile, "secret");
			expect(
				isWithinDirectory(realpathOrAncestor(siblingFile), allowedReal),
			).toBe(false);

			const escapingLink = path.join(allowed, "dangling.pdf");
			fs.symlinkSync(path.join(outside, "missing.pdf"), escapingLink);
			expect(
				isWithinDirectory(realpathOrAncestor(escapingLink), allowedReal),
			).toBe(false);

			const validFile = path.join(allowed, "doc.pdf");
			fs.writeFileSync(validFile, "%PDF-1.4");
			expect(
				isWithinDirectory(realpathOrAncestor(validFile), allowedReal),
			).toBe(true);
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}
	});
});

describe("resolveMarkitdownPath & resolveRepomixPath", () => {
	const savedMarkitdown = process.env.MARKITDOWN_PATH;
	const savedRepomix = process.env.REPOMIX_PATH;

	afterEach(() => {
		if (savedMarkitdown === undefined) delete process.env.MARKITDOWN_PATH;
		else process.env.MARKITDOWN_PATH = savedMarkitdown;
		if (savedRepomix === undefined) delete process.env.REPOMIX_PATH;
		else process.env.REPOMIX_PATH = savedRepomix;
	});

	test("honors MARKITDOWN_PATH, project .venv, and PATH fallback", () => {
		process.env.MARKITDOWN_PATH = "/opt/markitdown/bin/markitdown";
		expect(resolveMarkitdownPath("/anywhere")).toBe(
			"/opt/markitdown/bin/markitdown",
		);

		delete process.env.MARKITDOWN_PATH;
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mdfy-bin-"));
		try {
			expect(resolveMarkitdownPath(tmp)).toBe("markitdown");

			const isWin = process.platform === "win32";
			const binDir = path.join(tmp, ".venv", isWin ? "Scripts" : "bin");
			fs.mkdirSync(binDir, { recursive: true });
			const expected = path.join(binDir, `markitdown${isWin ? ".exe" : ""}`);
			fs.writeFileSync(expected, "");
			expect(resolveMarkitdownPath(tmp)).toBe(expected);
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}
	});

	test("honors REPOMIX_PATH and PATH fallback", () => {
		process.env.REPOMIX_PATH = "/opt/repomix/bin/repomix";
		expect(resolveRepomixPath("/anywhere")).toBe("/opt/repomix/bin/repomix");

		delete process.env.REPOMIX_PATH;
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mdfy-repomix-"));
		try {
			expect(resolveRepomixPath(tmp)).toBe("repomix");
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}
	});
});
