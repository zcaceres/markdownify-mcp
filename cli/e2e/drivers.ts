import { join } from "node:path";
import type { FormFactor } from "../../src/e2e-verification/nouns.ts";
import { provisionCli } from "./cli-driver.ts";
import {
	type ActiveFormFactor,
	buildLocalAllowedPaths,
	type ProvisionContext,
	resolveAdHocFile,
} from "./driver-shared.ts";
import { provisionDockerHttp, provisionLocalHttp } from "./http-driver.ts";
import {
	provisionDockerStdio,
	provisionNodeOrBunStdio,
	provisionNpmPackage,
} from "./stdio-driver.ts";

export {
	type ActiveCliFormFactor,
	type ActiveFormFactor,
	type ActiveMcpFormFactor,
	envRecord,
	type ProvisionContext,
	resolveAdHocFile,
} from "./driver-shared.ts";

export const provisionFormFactor = async (
	formFactor: FormFactor,
	ctx: ProvisionContext,
): Promise<ActiveFormFactor> => {
	const distEntry = join(ctx.projectRoot, "dist", "index.js");
	const distCliEntry = join(ctx.projectRoot, "dist", "cli.js");
	const adHoc = resolveAdHocFile(ctx.adHocFilePath);
	const localAllowedPaths = buildLocalAllowedPaths(ctx.sampleDir, adHoc?.dir);

	switch (formFactor) {
		case "cli":
			return provisionCli(ctx, distCliEntry, localAllowedPaths, adHoc);
		case "node-stdio":
		case "bun-stdio":
			return provisionNodeOrBunStdio(
				formFactor,
				ctx,
				distEntry,
				localAllowedPaths,
				adHoc,
			);
		case "local-http":
			return provisionLocalHttp(ctx, distEntry, localAllowedPaths, adHoc);
		case "docker-stdio":
			return provisionDockerStdio(ctx, adHoc);
		case "docker-http":
			return provisionDockerHttp(ctx, adHoc);
		case "npm-package":
			return provisionNpmPackage(ctx, distEntry, localAllowedPaths, adHoc);
		default: {
			const exhaustive: never = formFactor;
			return exhaustive;
		}
	}
};
