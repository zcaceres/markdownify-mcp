import type { CliMockControls } from "../../src/integrations/cli-mock.ts";
import { parseDuration } from "../../src/integrations/clock/mock.ts";
import { err, ok } from "../../src/shared/types.ts";
import type { Command } from "../command.ts";
import type { World } from "../world.ts";

export const createMockCliCommand = (options: {
	readonly name: string;
	readonly usage: string;
	readonly summary: string;
	readonly inspectSubcommand: string;
	readonly inspect: (world: World) => string;
	readonly getControls: (
		world: Extract<World, { readonly mode: "mock" }>,
	) => CliMockControls;
}): Command => ({
	kind: "world",
	usage: options.usage,
	summary: options.summary,
	run: async ([sub, ...rest], world) => {
		if (sub === options.inspectSubcommand) {
			if (rest.length > 0) return err(`usage: ${options.usage}`);
			return ok([options.inspect(world)]);
		}
		if (world.mode === "live") {
			if (!sub) return err(`usage: ${options.usage}`);
			return err(`${options.name} ${sub} is only available in mock mode`);
		}
		const controls = options.getControls(world);
		switch (sub) {
			case "stub": {
				const text = rest.join(" ").replaceAll("\\n", "\n");
				controls.stub(text);
				return ok([`${options.name} stubbed`]);
			}
			case "empty":
				controls.setEmpty();
				return ok([`${options.name} set to empty output`]);
			case "fail": {
				const reason = rest.join(" ");
				if (!reason) return err(`usage: ${options.usage}`);
				controls.setFail(reason);
				return ok([`${options.name} set to fail`]);
			}
			case "missing":
				controls.setMissing();
				return ok([`${options.name} set to missing`]);
			case "slow": {
				if (rest.length !== 1) return err(`usage: ${options.usage}`);
				const duration = parseDuration(rest[0] ?? "");
				if (!duration.ok) return err(duration.error);
				controls.setSlow(duration.value.ms);
				return ok([`${options.name} latency -> ${duration.value.ms}ms`]);
			}
			default:
				return err(`usage: ${options.usage}`);
		}
	},
});
