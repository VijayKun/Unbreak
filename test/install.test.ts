import { afterEach, expect, it, vi } from "vitest";
import { install } from "../src/browser.js";

// Simulate both absent and newly installed runtimes without using the developer's
// Playwright installation or downloading browsers in unit tests.
const mock = vi.hoisted(() => ({
	installed: false,
	spawn: vi.fn(),
	mkdir: vi.fn(),
}));
vi.mock("node:fs", () => ({ mkdirSync: mock.mkdir }));
vi.mock("cross-spawn", () => ({ default: { sync: mock.spawn } }));
vi.mock("node:module", () => ({
	createRequire: () =>
		Object.assign(
			() => {
				if (!mock.installed) throw Error("missing");
				return { version: "1.66.1" };
			},
			{ resolve: () => "playwright/package.json" },
		),
}));
afterEach(() => {
	vi.unstubAllEnvs();
	mock.installed = false;
	mock.spawn.mockReset();
	mock.mkdir.mockClear();
});
it("bootstraps an empty cache without allowing npm lifecycle scripts", () => {
	vi.stubEnv("NPM_CONFIG_ALLOW_SCRIPTS", "example");
	vi.stubEnv("npm_config_strict_allow_scripts", "true");
	mock.spawn.mockImplementation(() => {
		mock.installed = true;
		return { status: 0 };
	});
	install();
	expect(mock.mkdir).toHaveBeenCalledOnce();
	const [cmd, args, opts] = mock.spawn.mock.calls[0];
	expect(cmd).toBe("npm");
	expect(args).toEqual([
		"install",
		"--ignore-scripts",
		"--no-audit",
		"--no-fund",
		"--prefix",
		opts.cwd,
		"playwright@1.66.1",
	]);
	expect(
		Object.keys(opts.env).some((k) => /^npm_config_allow_scripts$/i.test(k)),
	).toBe(false);
	expect(opts.env.npm_config_strict_allow_scripts).toBe("true");
	expect(process.env.NPM_CONFIG_ALLOW_SCRIPTS).toBe("example");
	expect(mock.spawn.mock.calls[1][1].slice(1)).toEqual([
		"install",
		"chromium",
		"--only-shell",
	]);
});
it.each([1, null])(
	"stops on npm failure %s without a permissive retry",
	(status) => {
		mock.spawn.mockReturnValue({ status });
		expect(install).toThrow(/optional Playwright/);
		expect(mock.spawn).toHaveBeenCalledOnce();
	},
);
it("distinguishes a browser download failure from npm failure", () => {
	mock.installed = true;
	mock.spawn.mockReturnValue({ status: 1 });
	expect(install).toThrow(/Chromium download/);
	expect(mock.spawn.mock.calls[0][0]).toBe(process.execPath);
});
