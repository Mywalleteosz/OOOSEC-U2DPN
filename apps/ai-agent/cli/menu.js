import { npmInstall, npmDev, npmBuild } from "../core/npm.js";
import { gitStatus, gitLog, gitDiff } from "../core/git.js";
import { chat } from "../ai/client.js";

export async function menu(choice) {
  switch (choice) {

    case "1":
      return npmInstall();

    case "2":
      return npmDev();

    case "3":
      return npmBuild();

    case "5":
      return gitStatus();

    case "6":
      return gitLog();

    case "7":
      return chat("Explain this project:\n" + gitDiff());

    case "8":
      return chat("Fix errors in this repo:\n" + gitDiff());

    case "9":
      return chat("Generate smart contract (ERC20 + whitelist + mint)");

    default:
      return "Unknown command";
  }
}
