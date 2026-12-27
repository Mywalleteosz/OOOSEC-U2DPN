import { execSync } from "child_process";

export function run(cmd) {
  try {
    return execSync(cmd, { stdio: "pipe" }).toString();
  } catch (e) {
    return e.stdout?.toString() + "\n" + e.stderr?.toString();
  }
}
