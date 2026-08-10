import { db } from "@/lib/db";
import { seedDemoData } from "@/lib/demo-seed";

seedDemoData()
  .then(() => console.log("Demo data seeded."))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
