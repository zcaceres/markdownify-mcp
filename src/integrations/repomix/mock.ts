import type {
	RepomixError,
	RepomixOutput,
	RunRepomix,
} from "../../git-repo-conversion/ports.js";
import { ok, type Result } from "../../shared/types.js";
import { type CliMockControls, createCliMockEngine } from "../cli-mock.js";
import type { ClockMock } from "../clock/mock.js";

export type RepomixMock = CliMockControls & {
	readonly run: RunRepomix;
	readonly lastArgs: () => readonly string[] | undefined;
};

export const createRepomixMock = (clock?: ClockMock): RepomixMock => {
	const engine = createCliMockEngine(clock);
	let recordedArgs: readonly string[] | undefined;

	return {
		stub: engine.stub,
		setEmpty: engine.setEmpty,
		setFail: engine.setFail,
		setMissing: engine.setMissing,
		setSlow: engine.setSlow,
		lastArgs: () => recordedArgs,
		run: async (
			args: readonly string[],
			timeoutMs: number,
		): Promise<Result<RepomixOutput, RepomixError>> => {
			recordedArgs = [...args];
			const result = engine.execute(timeoutMs);
			if (!result.ok) return result;
			return ok({ stdout: result.value, stderr: "" });
		},
	};
};
