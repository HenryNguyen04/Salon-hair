const app = require("./app");
const env = require("./config/env");

app.listen(env.port, () => {
  console.log(`Maple Leaf Salon chạy tại http://localhost:${env.port}`);
  console.log(`Frontend: ${env.frontendDir}`);
});
