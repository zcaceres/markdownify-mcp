import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	isBlockedHostname,
	isPrivateOrReservedIp,
	normalizeHostname,
	resolvePublicHost,
} from "./ip.js";
import { isWithinDirectory } from "./local-access.js";
import {
	expandHome,
	realpathOrAncestor,
	resolveMarkitdownPath,
	resolveRepomixPath,
} from "./runtime.js";
import { err, ok } from "./types.js";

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
		for (const privateIp of [
			"0.0.0.0",
			"10.0.0.1",
			"100.64.0.1",
			"127.0.0.1",
			"169.254.169.254",
			"172.16.0.1",
			"192.168.1.1",
			"224.0.0.1",
			"::",
			"::1",
			"::ffff:7f00:1",
			"::ffff:a9fe:a9fe",
			"0:0:0:0:0:ffff:7f00:1",
			"64:ff9b::127.0.0.1",
			"fc00::1",
			"fe80::1%eth0",
			"ff02::1",
		]) {
			expect(isPrivateOrReservedIp(privateIp)).toBe(true);
		}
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

	test("resolvePublicHost rejects blocked hosts, private IPs, and DNS failures while passing public literals and records (I1, D14)", async () => {
		let dnsCalls = 0;
		const stubDns = async (hostname: string) => {
			dnsCalls += 1;
			if (hostname === "public.example") {
				return ok([{ address: "93.184.216.34", family: 4 }]);
			}
			if (hostname === "rebind.example") {
				return ok([
					{ address: "93.184.216.34", family: 4 },
					{ address: "10.0.0.1", family: 4 },
				]);
			}
			if (hostname === "empty.example") {
				return ok([]);
			}
			return err("ENOTFOUND");
		};

		expect(await resolvePublicHost("LOCALHOST.", stubDns)).toEqual(
			err({ kind: "blocked-host", hostname: "localhost" }),
		);
		expect(await resolvePublicHost("[::1]", stubDns)).toEqual(
			err({ kind: "blocked-host", hostname: "::1" }),
		);
		expect(await resolvePublicHost("93.184.216.34", stubDns)).toEqual(
			ok([{ address: "93.184.216.34", family: 4 }]),
		);
		expect(
			await resolvePublicHost("[2606:2800:220:1:248:1893:25c8:1946]", stubDns),
		).toEqual(
			ok([{ address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 }]),
		);
		expect(dnsCalls).toBe(0);

		expect(await resolvePublicHost("public.example.", stubDns)).toEqual(
			ok([{ address: "93.184.216.34", family: 4 }]),
		);
		expect(await resolvePublicHost("rebind.example", stubDns)).toEqual(
			err({ kind: "blocked-ip", hostname: "rebind.example" }),
		);
		expect(await resolvePublicHost("empty.example", stubDns)).toEqual(
			err({ kind: "dns-failed", hostname: "empty.example" }),
		);
		expect(await resolvePublicHost("missing.example", stubDns)).toEqual(
			err({ kind: "dns-failed", hostname: "missing.example" }),
		);
		expect(dnsCalls).toBe(4);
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
			expect(isWithinDirectory(allowedReal, allowedReal)).toBe(true);
			expect(
				isWithinDirectory(path.join(allowedReal, "..foo.md"), allowedReal),
			).toBe(true);
			expect(isWithinDirectory("/etc/passwd", "/")).toBe(true);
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

	test("honors REPOMIX_PATH, bundled bin (including win32 .cmd), and PATH fallback (D4)", () => {
		process.env.REPOMIX_PATH = "/opt/repomix/bin/repomix";
		expect(resolveRepomixPath("/anywhere")).toBe("/opt/repomix/bin/repomix");

		delete process.env.REPOMIX_PATH;
		const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mdfy-repomix-"));
		try {
			expect(resolveRepomixPath(tmp, "linux")).toBe("repomix");
			const binDir = path.join(tmp, "node_modules", ".bin");
			fs.mkdirSync(binDir, { recursive: true });
			const unixBin = path.join(binDir, "repomix");
			const winBin = path.join(binDir, "repomix.cmd");
			fs.writeFileSync(unixBin, "");
			fs.writeFileSync(winBin, "");
			expect(resolveRepomixPath(tmp, "linux")).toBe(unixBin);
			expect(resolveRepomixPath(tmp, "win32")).toBe(winBin);
		} finally {
			fs.rmSync(tmp, { recursive: true, force: true });
		}
	});
});
