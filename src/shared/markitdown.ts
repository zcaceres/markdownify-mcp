import type { Result } from "./types.js";

/** Actionable hint appended when markitdown fails due to missing optional extras (D4, D22). */
export const SLIM_DOCKER_HINT =
	"This format requires markitdown[all] (full local install) rather than the slim Docker pdf profile.";

export type MarkitdownError =
	| { readonly kind: "missing" }
	| { readonly kind: "timeout"; readonly timeoutMs: number }
	| { readonly kind: "failed"; readonly reason: string };

export type ConvertWithMarkitdown = (
	inputPath: string,
	timeoutMs: number,
) => Promise<Result<string, MarkitdownError>>;

export const formatMarkitdownError = (error: MarkitdownError): string => {
	switch (error.kind) {
		case "missing":
			return "markitdown executable not found";
		case "timeout":
			return `Conversion timed out after ${error.timeoutMs}ms`;
		case "failed":
			if (error.reason.includes("MissingDependencyException")) {
				return `Conversion failed: ${error.reason}. ${SLIM_DOCKER_HINT}`;
			}
			return `Conversion failed: ${error.reason}`;
		default: {
			const exhaustive: never = error;
			return exhaustive;
		}
	}
};
