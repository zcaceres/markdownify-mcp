import { err, ok, type Result } from "../shared/types.js";
import type { ClockMock } from "./clock/mock.js";

type CliMockMode =
	| { readonly kind: "ok"; readonly text: string }
	| { readonly kind: "empty" }
	| { readonly kind: "failed"; readonly reason: string }
	| { readonly kind: "missing" };

export type CliMockError =
	| { readonly kind: "missing" }
	| { readonly kind: "timeout"; readonly timeoutMs: number }
	| { readonly kind: "failed"; readonly reason: string };

export type CliMockControls = {
	readonly stub: (text: string) => void;
	readonly setEmpty: () => void;
	readonly setFail: (reason: string) => void;
	readonly setMissing: () => void;
	readonly setSlow: (durationMs: number) => void;
};

export type CliMockEngine = CliMockControls & {
	readonly execute: (timeoutMs: number) => Result<string, CliMockError>;
};

export const createCliMockEngine = (clock?: ClockMock): CliMockEngine => {
	let mode: CliMockMode = { kind: "ok", text: "" };
	let delayMs = 0;

	return {
		stub: (text) => {
			mode = { kind: "ok", text };
		},
		setEmpty: () => {
			mode = { kind: "empty" };
		},
		setFail: (reason) => {
			mode = { kind: "failed", reason };
		},
		setMissing: () => {
			mode = { kind: "missing" };
		},
		setSlow: (ms) => {
			delayMs = ms;
		},
		execute: (timeoutMs) => {
			if (delayMs > timeoutMs) {
				clock?.advance({ ms: timeoutMs });
				return err({ kind: "timeout", timeoutMs });
			}
			if (delayMs > 0) {
				clock?.advance({ ms: delayMs });
			}
			switch (mode.kind) {
				case "ok":
					return ok(mode.text);
				case "empty":
					return ok("   \n  ");
				case "failed":
					return err({ kind: "failed", reason: mode.reason });
				case "missing":
					return err({ kind: "missing" });
				default: {
					const exhaustive: never = mode;
					return exhaustive;
				}
			}
		},
	};
};
