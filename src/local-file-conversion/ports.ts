import type {
	ExpandHome,
	ResolveRealpath,
	StatFile,
} from "../shared/local-access.js";
import type { ConvertWithMarkitdown } from "../shared/markitdown.js";

export type {
	ExpandHome,
	ResolveRealpath,
	StatFile,
} from "../shared/local-access.js";
export type {
	ConvertWithMarkitdown,
	MarkitdownError,
} from "../shared/markitdown.js";

export type LocalFileConversionPorts = {
	readonly expandHome: ExpandHome;
	readonly resolveRealpath: ResolveRealpath;
	readonly statFile: StatFile;
	readonly convertWithMarkitdown: ConvertWithMarkitdown;
};
