import type { Command } from "../command.ts";
import { createMockCliCommand } from "./mock-cli.ts";

export const repomix: Command = createMockCliCommand({
	name: "repomix",
	usage:
		"repomix stub <text...> | repomix empty | repomix fail <reason...> | repomix missing | repomix slow <duration> | repomix last-args",
	summary:
		"control mock repomix CLI output, latency, failures, and recorded arguments",
	inspectSubcommand: "last-args",
	inspect: (world) => {
		const recorded = world.repomix.lastArgs();
		return `last args: ${recorded ? recorded.join(" ") : "(none)"}`;
	},
	getControls: (world) => world.repomix,
});
