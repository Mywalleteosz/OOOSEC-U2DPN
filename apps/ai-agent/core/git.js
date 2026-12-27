import { run } from "./shell.js";

export const gitStatus = () => run("git status");
export const gitLog = () => run("git log -5 --oneline");
export const gitDiff = () => run("git diff");
