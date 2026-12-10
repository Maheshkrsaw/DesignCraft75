const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");

const ignored = new Set([
  "node_modules",
  ".git",
  ".netlify",
  ".agents",
  ".vscode",
  "build",
  "dist"
]);

function findReactProjects(dir) {
  let projects = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ignored.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    const packageFile = path.join(fullPath, "package.json");

    if (fs.existsSync(packageFile)) {
      projects.push(fullPath);
    }

    projects = projects.concat(findReactProjects(fullPath));
  }

  return projects;
}

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: "inherit",
    shell: process.platform === "win32"
  });

  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(" ")}`);
  }
}

try {
  console.log("Cleaning dist folder...");
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  console.log("Copying static projects...");

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;

    const name = entry.name;
    if (!/^\d{2}-/.test(name) && !["Portfolio", "test"].includes(name)) {
      continue;
    }

    const source = path.join(root, name);

    if (!fs.existsSync(path.join(source, "package.json"))) {
      fs.cpSync(source, path.join(dist, name), { recursive: true });
    }
  }

  const projects = findReactProjects(root);

  console.log(`Found ${projects.length} React projects.`);

  for (const project of projects) {
    const relativePath = path.relative(root, project);
    const buildPath = path.join(project, "build");
    const outputPath = path.join(dist, relativePath);

    console.log(`\nBuilding: ${relativePath}`);

    run("npm", ["ci", "--no-audit", "--no-fund"], project);

    run(
      "npm",
      ["run", "build"],
      project,
      { ...process.env, PUBLIC_URL: "." }
    );

    if (!fs.existsSync(buildPath)) {
      throw new Error(`Build folder not found: ${relativePath}`);
    }

    fs.mkdirSync(outputPath, { recursive: true });
    fs.cpSync(buildPath, outputPath, { recursive: true });

    console.log(`Copied to dist/${relativePath}`);
  }

  console.log("\nAll projects built successfully!");
} catch (error) {
  console.error("\nBUILD FAILED:", error.message);
  process.exit(1);
}
