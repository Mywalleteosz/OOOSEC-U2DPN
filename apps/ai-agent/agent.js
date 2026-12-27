require('dotenv').config();
const fs = require('fs');
const readline = require('readline');
const { execSync } = require('child_process');
const OpenAI = require('openai');

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MEMORY_FILE = "./memory.json";

function loadMemory() {
  if (!fs.existsSync(MEMORY_FILE)) return {};
  return JSON.parse(fs.readFileSync(MEMORY_FILE));
}

function saveMemory(data) {
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2));
}

function runSkill(cmd) {
  try {
    return execSync(cmd).toString();
  } catch (e) {
    return "Skill error: " + e.message;
  }
}

async function askAI(input, memory) {
  const res = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `
Ты AI-агент в Termux.

У тебя есть команды:
- plan: разбей задачу на шаги
- memory: сохраняй и используй факты
- skills: выполняй системные команды (openclaw, ls, pwd и тд)

Текущая память:
${JSON.stringify(memory)}
        `
      },
      { role: "user", content: input }
    ],
  });

  console.log("\n🤖:", res.choices[0].message.content, "\n");
}

function parseCommand(input, memory) {
  const [cmd, ...rest] = input.split(" ");
  const arg = rest.join(" ");

  // 🧠 MEMORY
  if (cmd === "memory") {
    if (!arg) {
      console.log(memory);
      return true;
    }
    memory[arg.split("=")[0]] = arg.split("=")[1];
    saveMemory(memory);
    console.log("🧠 saved");
    return true;
  }

  // 📌 PLAN
  if (cmd === "plan") {
    console.log("📌 PLAN:");
    console.log("- " + arg.split(" ").join("\n- "));
    return true;
  }

  // ⚙️ SKILLS
  if (cmd === "skills") {
    const result = runSkill(arg);
    console.log("⚙️ RESULT:\n", result);
    return true;
  }

  return false;
}

function loop() {
  const memory = loadMemory();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  async function ask() {
    rl.question("🧑 You: ", async (input) => {
      if (input === "exit") process.exit(0);

      const handled = parseCommand(input, memory);

      if (!handled) {
        await askAI(input, memory);
      }

      ask();
    });
  }

  ask();
}

loop();
