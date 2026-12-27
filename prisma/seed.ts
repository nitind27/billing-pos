import { PlanInterval, PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash("Admin@123", 10);

  // Seed default Subscription Plans (required by Super Admin when creating client stores)
  const starterPlan = await prisma.subscriptionPlan.upsert({
    where: { code: "STARTER_TRIAL" },
    update: {},
    create: {
      name: "Starter Trial",
      code: "STARTER_TRIAL",
      description: "14-day starter plan for small retail counters",
      price: 0,
      interval: PlanInterval.MONTHLY,
      durationDays: 14,
      maxProducts: 250,
      maxBillsPerMonth: 500,
      allowWhatsapp: true,
      allowSms: false,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    },
  });

  const proPlan = await prisma.subscriptionPlan.upsert({
    where: { code: "RETAIL_PRO" },
    update: {},
    create: {
      name: "Retail Pro",
      code: "RETAIL_PRO",
      description:
        "Complete billing, stock, customer ledger, WhatsApp & SMS gateway support",
      price: 499,
      interval: PlanInterval.MONTHLY,
      durationDays: 30,
      maxProducts: 5000,
      maxBillsPerMonth: 25000,
      allowWhatsapp: true,
      allowSms: true,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    },
  });

  const enterprisePlan = await prisma.subscriptionPlan.upsert({
    where: { code: "ENTERPRISE" },
    update: {},
    create: {
      name: "Enterprise Yearly",
      code: "ENTERPRISE",
      description:
        "Unlimited retail catalog, high-volume billing, and full messaging automation",
      price: 4999,
      interval: PlanInterval.YEARLY,
      durationDays: 365,
      maxProducts: 50000,
      maxBillsPerMonth: 500000,
      allowWhatsapp: true,
      allowSms: true,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    },
  });

  // Super Admin ONLY (Zero dummy stores, zero dummy users, zero dummy products)
  const superAdmin = await prisma.user.upsert({
    where: { email: "admin@billbadshah.in" },
    update: {
      name: "BillBadshah Super Admin",
      passwordHash: adminPasswordHash,
      role: UserRole.SUPER_ADMIN,
      storeId: null,
      isActive: true,
    },
    create: {
      name: "BillBadshah Super Admin",
      email: "admin@billbadshah.in",
      passwordHash: adminPasswordHash,
      role: UserRole.SUPER_ADMIN,
      storeId: null,
      isActive: true,
    },
  });

  console.log("Clean Super-Admin-only seed completed:", {
    superAdmin: superAdmin.email,
    plans: [starterPlan.name, proPlan.name, enterprisePlan.name],
  });
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
