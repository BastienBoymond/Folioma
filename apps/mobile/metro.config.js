const { getDefaultConfig } = require("@react-native/metro-config");
const path = require("path");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Watch the entire monorepo for changes in shared libs
config.watchFolders = [monorepoRoot];

// Resolve packages from root node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(monorepoRoot, "node_modules"),
];

module.exports = config;
