// Fails if something is already serving on a port: `node check-port.ts 5173`.
// Vocs has no way to turn off Vite's search for a free port, so without this
// the docs would drift onto another app's port.
import { connect } from "node:net";

const port = Number(process.argv[2]);
const socket = connect({ host: "localhost", port });
socket.on("connect", () => {
  console.error(`Port ${port} is already in use.`);
  process.exit(1);
});
// Nothing answered, so the port is free.
socket.on("error", () => process.exit(0));
