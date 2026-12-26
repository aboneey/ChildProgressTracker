import { PrismaClient, type UserRole } from "@prisma/client";
import { hashPassword, passwordProblem } from "../src/server/auth/password";
import { seedCatalogues } from "./seed-catalogues";
import { seedGoals } from "./seed-goals";

const prisma = new PrismaClient();

async function seedUser(input: {
  email: string | undefined;
  password: string | undefined;
  name: string | undefined;
  role: UserRole;
}) {
  const email = input.email?.trim().toLowerCase();
  const password = input.password ?? "";
  const name = input.name?.trim();
  if (!email || !name || passwordProblem(password)) {
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return;
  }
  await prisma.user.create({
    data: {
      email,
      name,
      role: input.role,
      passwordHash: await hashPassword(password),
    },
  });
}

async function main() {
  const timezone = process.env.APP_TIMEZONE?.trim() || "Asia/Kolkata";

  await prisma.systemSetting.upsert({
    where: { key: "timezone" },
    update: { value: timezone },
    create: { key: "timezone", value: timezone },
  });

  const catalogues = await seedCatalogues(prisma);
  if (catalogues.ran) {
    console.log(
      `seeded catalogues: ${catalogues.branches} branches, ${catalogues.diagnoses} diagnoses, ${catalogues.therapies} therapies`,
    );
  }

  const goals = await seedGoals(prisma);
  if (goals.ran) {
    console.log(`seeded therapy goals: ${goals.goals}`);
  }

  await seedUser({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME,
    role: "ADMIN",
  });
  await seedUser({
    email: process.env.STAFF_EMAIL,
    password: process.env.STAFF_PASSWORD,
    name: process.env.STAFF_NAME,
    role: "STAFF",
  });
  await seedUser({
    email: process.env.SPECIALIST_EMAIL,
    password: process.env.SPECIALIST_PASSWORD,
    name: process.env.SPECIALIST_NAME,
    role: "SPECIALIST",
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : "Seed failed");
    await prisma.$disconnect();
    process.exit(1);
  });
