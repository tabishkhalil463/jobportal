const major = Number(process.versions.node.split(".")[0]);

if (major !== 24) {
  console.error(`JobPortal requires Node.js 24. This terminal uses ${process.version}.`);
  console.error("On Windows with nvm, run nvm use 24.13.1, then retry.");
  process.exitCode = 1;
}
