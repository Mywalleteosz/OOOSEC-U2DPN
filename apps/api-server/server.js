const express = require("express");
const app = express();

app.use(express.json());
function agentReply(message) {
  if (message.includes("привет")) {
    return "Привет 👋 Я твой агент";
  }

  if (message.includes("время")) {
    return "Я пока не умею смотреть время ⏳ но скоро научусь";
  }

  return "Я не понял запрос 🤖";
}
app.post("/chat", (req, res) => {
  const userMessage = req.body.message;

  const reply = agentReply(userMessage);

  res.json({
    input: userMessage,
    response: reply
  });
});
app.listen(3000, () => {
  console.log("Agent API running on http://localhost:3000");
});
