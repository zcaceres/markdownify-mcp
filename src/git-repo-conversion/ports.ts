import type { ResolveHost } from "../shared/ip.js";
import type { Result } from "../shared/types.js";

export type { ResolvedAddress, ResolveHost } from "../shared/ip.js";

export type RepomixOutput = {
	readonly stdout: string;
	readonly stderr: string;
};

export type RepomixError =
	| { readonly kind: "missing" }
	| { readonly kind: "timeout"; readonly timeoutMs: number }
	| { readonly kind: "failed"; readonly reason: string };

export type RunRepomix = (
	args: readonly string[],
	timeoutMs: number,
) => Promise<Result<RepomixOutput, RepomixError>>;

export type GitRepoConversionPorts = {
	readonly resolveHost: ResolveHost;
	readonly runRepomix: RunRepomix;
};
