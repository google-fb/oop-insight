import { server } from "./app.mjs";
const port = Number(process.env.PORT || 3000);
server().listen(port, "0.0.0.0", () =>
  console.log("OOP Insight listening on " + port),
);
