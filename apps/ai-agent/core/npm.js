import { run } from "./shell.js";

export const npmInstall = () => run("npm install");
export const npmDev = () => run("npm run dev");
export const npmBuild = () => run("npm run build");
