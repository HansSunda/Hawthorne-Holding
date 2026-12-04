import dotenv from "dotenv";
import { advanceHoldingSimulation } from "../src/lib/sim/runner";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

async function main() {
  const rawArg = process.argv[2] ?? "1";
  const days = Number.parseInt(rawArg, 10);
  if (Number.isNaN(days) || days < 1) {
    throw new Error(`Invalid days argument: ${rawArg}`);
  }

  console.log(`Advancing Hawthorne Holding F&B simulation by ${days} day(s)...`);
  const res = await advanceHoldingSimulation(days);
  console.log(JSON.stringify(res, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Simulation failed:", err);
    process.exit(1);
  });
