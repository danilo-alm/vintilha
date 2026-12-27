const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const repository = path.resolve(__dirname, "..");
const shared = path.join(repository, "src");
const config = getDefaultConfig(__dirname);

// The rules, texts and drawings are the web's own files, never copies (D-55).
config.watchFolders = [shared, path.join(repository, "public")];
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];
config.resolver.assetExts = [...config.resolver.assetExts, "svg"];
config.resolver.sourceExts = config.resolver.sourceExts.filter(
  (extension) => extension !== "svg",
);

/** The web draws icons as DOM; the app draws the same shapes natively. */
const createIcon = path.join(shared, "components/icons/create-icon.tsx");
const nativeCreateIcon = path.join(__dirname, "src/ui/create-icon.tsx");

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const resolve = resolveRequest ?? context.resolveRequest;
  // `next-intl` is `use-intl` with parts for Next, which do not exist here.
  const target =
    name === "next-intl"
      ? "use-intl"
      : name.startsWith("@/")
        ? path.join(shared, name.slice(2))
        : name.startsWith("~/")
          ? path.join(__dirname, "src", name.slice(2))
          : name;
  const fromShared = context.originModulePath.startsWith(shared + path.sep);
  // One copy of React and of every package: the app's.
  if (fromShared && !/^[./]/.test(target))
    return resolve(
      { ...context, originModulePath: path.join(__dirname, "package.json") },
      target,
      platform,
    );
  const found = resolve(context, target, platform);
  return found.filePath === createIcon
    ? { ...found, filePath: nativeCreateIcon }
    : found;
};

module.exports = config;
