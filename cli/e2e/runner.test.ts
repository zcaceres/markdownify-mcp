import { describe, expect, test } from "bun:test";
import { classifyCaseOutcome } from "../../src/e2e-verification/verbs.ts";
import { adHocToCase } from "./runner.ts";

describe("adHocToCase (VF-11, D4, D16, D42, D51)", () => {
	test("allows empty output for compact convert-local-file probes targeting image files", () => {
		const testCase = adHocToCase({
			tool: "convert-local-file",
			filePath: "/workspace/src/sample-data/test.JPG",
		});

		expect(testCase.expectByProfile.full).toEqual({
			kind: "ok",
			allowEmpty: true,
		});
		expect(testCase.expectByProfile["slim-pdf"]).toEqual({
			kind: "ok",
			allowEmpty: true,
		});

		const outcome = classifyCaseOutcome("bun-stdio", testCase, {
			isError: false,
			text: "",
			hasOutputPath: false,
			durationMs: 12,
		});
		expect(outcome.status).toBe("PASS");
	});

	test("allows empty output for image URL ad-hoc probes (D16)", () => {
		const testCase = adHocToCase({
			tool: "convert-web-url",
			url: "https://example.com/assets/diagram.png?v=2",
		});

		expect(testCase.expectByProfile.full).toEqual({
			kind: "ok",
			allowEmpty: true,
		});
	});

	test("still requires non-empty output for compact convert-local-file probes targeting non-image files", () => {
		const testCase = adHocToCase({
			tool: "convert-local-file",
			filePath: "/workspace/src/sample-data/test.pdf",
		});

		expect(testCase.expectByProfile.full).toEqual({
			kind: "ok",
			allowEmpty: false,
		});
		expect(testCase.expectByProfile["slim-pdf"]).toEqual({
			kind: "ok",
			allowEmpty: false,
		});
	});
});
