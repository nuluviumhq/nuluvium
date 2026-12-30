/** This package's version. A test keeps it equal to package.json, server.json and the plugin files. */
export const VERSION = "0.6.5";

/** The exact package for commands we print, so a later run never installs code the user has not chosen. */
export const PINNED_PACKAGE = `@nuluvium/mcp@${VERSION}`;
