#!/usr/bin/env node
const { execSync } = require("child_process");
const path = require("path");

const gradlew =
  process.platform === "win32"
    ? path.join("apps", "mobile", "android", "gradlew.bat")
    : path.join(".", "apps", "mobile", "android", "gradlew");

const task = process.argv[2];
if (!task) {
  console.error("Usage: node scripts/gradlew.js <task>");
  process.exit(1);
}

execSync(`${gradlew} -p apps/mobile/android ${task}`, { stdio: "inherit" });
