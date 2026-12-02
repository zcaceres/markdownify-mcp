export const CLI_SUBCOMMANDS = ["web", "file", "repo", "read"] as const;

export type CliSubcommand = (typeof CLI_SUBCOMMANDS)[number];

export type CliInvocation =
	| { readonly kind: "help" }
	| { readonly kind: "version" }
	| {
			readonly kind: "web";
			readonly url: string;
			readonly json: boolean;
	  }
	| {
			readonly kind: "file";
			readonly filePath: string;
			readonly json: boolean;
	  }
	| {
			readonly kind: "repo";
			readonly repoUrl: string;
			readonly branch?: string;
			readonly compress: boolean;
			readonly json: boolean;
	  }
	| {
			readonly kind: "read";
			readonly filePath: string;
			readonly json: boolean;
	  };

export type CliMarkdownResult = {
	readonly path?: string;
	readonly text: string;
};

export type CliExecutionResult =
	| {
			readonly exitCode: 0;
			readonly stdout: string;
			readonly stderr: "";
	  }
	| {
			readonly exitCode: 1;
			readonly stdout: "";
			readonly stderr: string;
	  };
