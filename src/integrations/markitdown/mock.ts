import type {
	ConvertWithMarkitdown,
	MarkitdownError,
} from "../../shared/markitdown.js";
import type { Result } from "../../shared/types.js";
import { type CliMockControls, createCliMockEngine } from "../cli-mock.js";
import type { ClockMock } from "../clock/mock.js";

export type MarkitdownMock = CliMockControls & {
	readonly convert: ConvertWithMarkitdown;
	readonly lastInput: () => string | undefined;
};

export const createMarkitdownMock = (clock?: ClockMock): MarkitdownMock => {
	const engine = createCliMockEngine(clock);
	let recordedInput: string | undefined;

	return {
		stub: engine.stub,
		setEmpty: engine.setEmpty,
		setFail: engine.setFail,
		setMissing: engine.setMissing,
		setSlow: engine.setSlow,
		lastInput: () => recordedInput,
		convert: async (
			inputPath: string,
			timeoutMs: number,
		): Promise<Result<string, MarkitdownError>> => {
			recordedInput = inputPath;
			return engine.execute(timeoutMs);
		},
	};
};
