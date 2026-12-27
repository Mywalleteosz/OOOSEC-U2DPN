#!/usr/bin/env node

require("dotenv").config();

const fs = require("fs");
const readline = require("readline");
const { execSync } = require("child_process");
const OpenAI = require("openai");

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MEMORY_FILE = "./memory.json";

const ALLOWED = [
  "pwd",
  "ls",
  "mkdir",
  "touch",
  "cat",
  "echo",
  "cp",
  "mv",
  "npm",
  "node",
  "git"
];

function loadMemory() {
  if (!fs.existsSync(MEMORY_FILE)) return {};
  return JSON.parse(fs.readFileSync(MEMORY_FILE));
}

function saveMemory(memory) {
  fs.writeFileSync(
    MEMORY_FILE,
    JSON.stringify(memory, null, 2)
  );
}

function runSafeCommand(cmd) {

  const base = cmd.split(" ")[0];

  if (!ALLOWED.includes(base)) {
    return `⛔ Команда запрещена: ${base}`;
  }

  try {
    return execSync(cmd).toString();
  } catch (e) {
    return e.message;
  }
}

async function createPlan(task, memory) {

  const response =
    await client.chat.completions.create({

    model: "gpt-4o-mini",

    response_format: {
      type: "json_object"
    },

    messages: [

      {
        role: "system",

        content: `
Верни JSON.

Формат:

{
 "steps":[
   {
     "description":"",
     "command":""
   }
 ]
}

Используй только безопасные команды:

${ALLOWED.join(", ")}

Память:
${JSON.stringify(memory)}
`
      },

      {
        role: "user",
        content: task
      }
    ]
  });

  return JSON.parse(
    response.choices[0].message.content
  );
}

async function ask(question) {

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise(resolve => {

    rl.question(question, answer => {

      rl.close();

      resolve(answer);

    });

  });
}

async function main() {

  const task =
    process.argv.slice(2).join(" ");

  if (!task) {

    console.log(
      'Использование:\nagent do "задача"'
    );

    return;
  }

  const memory = loadMemory();

  console.log("🧠 Создаю план...\n");

  const plan =
    await createPlan(task, memory);

  console.log("📌 План:");

  for (const step of plan.steps) {

    console.log(
      `- ${step.description}`
    );
  }

  const ok =
    await ask(
      "\nВыполнить? (y/n): "
    );

  if (
    ok.toLowerCase() !== "y"
  ) return;

  for (const step of plan.steps) {

    if (!step.command) continue;

    console.log(
      `\n⚙️ ${step.command}`
    );

    console.log(
      runSafeCommand(
        step.command
      )
    );
  }

  memory.lastTask = task;

  saveMemory(memory);

  console.log(
    "\n✅ Готово"
  );
}

main();
