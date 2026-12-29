import type { Command } from "../command.ts";
import { createMockCliCommand } from "./mock-cli.ts";

export const markitdown: Command = createMockCliCommand({
	name: "markitdown",
	usage:
		"markitdown stub <text...> | markitdown empty | markitdown fail <reason...> | markitdown missing | markitdown slow <duration> | markitdown last-input",
	summary:
		"control mock markitdown CLI output, latency, failures, and recorded input",
	inspectSubcommand: "last-input",
	inspect: (world) => `last input: ${world.markitdown.lastInput() ?? "(none)"}`,
	getControls: (world) => world.markitdown,
});
